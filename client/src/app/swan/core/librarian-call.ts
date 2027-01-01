/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: One question to the librarian and one whole answer, whichever kind of model has the job: a server of your own,
 *          Claude Code, or a model through OpenCode. Thinking off, a low temperature where the server takes one, no tools and
 *          no files. Only the model it is given is asked. When that one fails, the problem says how, and nobody else gets the
 *          text. Also says in words where a model's questions go and what they cost. Ported from LibrarianCall.swift.
 * SRP/DRY check: Pass - the asking itself is the main process's (ModelsBridge.ask), which Chat uses too; who the librarian is,
 *          is the models' store; what is asked is librarian-question.ts.
 */
import type { AnswerPart, AskedAnswer, ModelChoice, ModelsBridge, PlainMessage, Problem, Sampling } from '../contracts';
import { isBlocked } from './librarian-answer';
import { LIBRARIAN_CONTEXT } from './librarian-question';

/**
 * Why the librarian gave no answer.
 *   notPicked  nobody has been picked yet
 *   unreached  nobody was there; the next question would fail the same way
 *   stopped    it was there, and refused, failed or was cut off before the end
 *   empty      it finished without a word of answer
 *   refused    the company's own safeguards stopped the text, so this model will not read it
 *   tooLong    the question was longer than what the model is loaded for
 *   changed    where it runs is not what it was when it was picked; nothing was sent
 */
export type LibrarianProblemKind = 'notPicked' | 'unreached' | 'stopped' | 'empty' | 'refused' | 'tooLong' | 'changed';
/** Branch on `kind`. With the code `cancelled` the caller stopped it, and nothing is known about the texts. */
export interface LibrarianProblem extends Problem { kind: LibrarianProblemKind; }

/** The calls of the main process that a question needs. `window.mrgooseSwan.models` is one. */
export type LibrarianLine = Pick<ModelsBridge, 'ask' | 'stop' | 'onPart'>;

/** Low, because the same submission should be filed the same way twice. */
export const LIBRARIAN_SAMPLING: Sampling = { temperature: 0.2, topP: 1 };
/** Twenty minutes: a large model may have to be loaded first, and that alone can take ten. */
export const LIBRARIAN_MINUTES = 20;
/** How long the end of an answer is waited for after it was told to stop. */
const STOP_SECONDS = 10;

export const LIBRARIAN_NOT_PICKED: LibrarianProblem = { kind: 'notPicked', problem: 'Pick a librarian first, in Set Up or on the Models screen. It can be any model you have.' };
const CANCELLED: LibrarianProblem = { kind: 'stopped', problem: 'This was stopped.', code: 'cancelled' };

export function librarianProblem(kind: LibrarianProblemKind, model: Pick<ModelChoice, 'name'>, reason = ''): LibrarianProblem {
  const what: Record<LibrarianProblemKind, string> = {
    notPicked: `The librarian (${model.name}) could not be reached.`,
    unreached: `The librarian (${model.name}) could not be reached.`,
    stopped: `The librarian (${model.name}) stopped before it had answered.`,
    empty: `The librarian (${model.name}) gave an empty answer.`,
    refused: `The librarian (${model.name}) was not allowed to read it.`,
    tooLong: `The question did not fit into the librarian (${model.name}). It needs a context of ${LIBRARIAN_CONTEXT.toLocaleString('en-US')} tokens, which you set where the model is loaded.`,
    changed: `The librarian (${model.name}) is not what it was when you picked it, so nothing was sent to it.`,
  };
  return { kind, problem: reason ? `${what[kind]} ${reason}` : what[kind] };
}

/**
 * What to note down for the submissions it was asked about, so that they are not the first ones again the next time. Null when the
 * texts were never sent, and nothing is known about them: then the next question would end the same way, whatever it is about.
 */
export function answerOfProblem(kind: LibrarianProblemKind): AskedAnswer | null {
  switch (kind) {
    case 'notPicked': case 'unreached': case 'changed': return null;
    case 'stopped': return 'failed';
    case 'empty': return 'empty';
    case 'refused': return 'refused';
    case 'tooLong': return 'tooLong';
  }
}

/**
 * When a model that ran at home does not any more. Null when all is as it was, or better. `picked` and `now` say whether the
 * model's questions stayed on your own machines then and now, as `staysHome` tells it.
 */
export function changedProblem(model: ModelChoice, picked: { staysHome: boolean }, now: { staysHome: boolean; ownServer?: boolean }): LibrarianProblem | null {
  if (!picked.staysHome || now.staysHome) return null;
  return librarianProblem('changed', model, `${whereItGoes(model, now.ownServer)}. Ask again if that is fine.`);
}

/** Whether a server says that a question was too long for the model. Each says it in its own way. */
export function isTooLong(said: string): boolean {
  const plain = said.toLowerCase();
  return ['context length', 'context_length', 'context size', 'context window', 'maximum context', 'n_ctx', 'prompt is too long', 'input is too long', 'prompt too long',
    'too many tokens', 'too many input tokens', 'maximum number of tokens'].some(words => plain.includes(words));
}

// ── Asking ──

type End = Extract<AnswerPart, { type: 'end' }>;

/**
 * The whole answer of this one model, or why there is none. Never rejects. `signal` stops it: the problem then has the code
 * `cancelled`. Every end comes through the main process, so a session or a program is gone before anything is reported.
 */
export async function askLibrarian(line: LibrarianLine, model: ModelChoice | null, messages: readonly PlainMessage[], signal?: AbortSignal,
  minutes = LIBRARIAN_MINUTES): Promise<{ text: string } | LibrarianProblem> {
  if (!model) return LIBRARIAN_NOT_PICKED;
  if (signal?.aborted) return CANCELLED;
  const requestId = crypto.randomUUID();
  let text = '', isLate = false;
  const end = await new Promise<End | Problem>(resolve => {
    let giveUp: ReturnType<typeof setTimeout> | undefined;
    const finish = (found: End | Problem) => {
      off();
      clearTimeout(limit);
      clearTimeout(giveUp);
      signal?.removeEventListener('abort', stop);
      resolve(found);
    };
    const stop = () => {
      void line.stop({ requestId });
      // The main process ends every answer. Should that end be lost, the wait is over all the same.
      giveUp ??= setTimeout(() => finish({ type: 'end', outcome: 'stopped', sampled: false }), STOP_SECONDS * 1000);
    };
    const off = line.onPart(event => {
      if (event.requestId !== requestId) return;
      if (event.part.type === 'text') text += event.part.text; else if (event.part.type === 'end') finish(event.part);
    });
    const limit = setTimeout(() => { isLate = true; stop(); }, minutes * 60_000);
    signal?.addEventListener('abort', stop, { once: true });
    // A line of one, so there is nobody to step in.
    void line.ask({ requestId, line: [model], messages: messages.map(one => ({ role: one.role, text: one.text })), thinking: 'off', sampling: LIBRARIAN_SAMPLING })
      .then(answer => { if ('problem' in answer) finish(answer); }, () => finish({ problem: '' }));
  });

  // An end has a `type`, and a refusal of the call has none. Both can have a `problem`.
  if (!('type' in end)) return end.code === 'cancelled' || signal?.aborted ? CANCELLED : librarianProblem('unreached', model, end.problem);
  if (end.outcome === 'stopped') {
    if (signal?.aborted) return CANCELLED;
    return librarianProblem('stopped', model, isLate ? `It took longer than ${minutes} minutes.` : '');
  }
  if (end.outcome === 'failed') {
    const said = end.problem ?? '';
    // The main process can say of an end that nobody was there, or that nothing was said. Where it does not, the words decide.
    const cause: unknown = Reflect.get(end, 'cause');
    if (cause === 'unreached') return librarianProblem('unreached', model, said);
    if (cause === 'empty') return librarianProblem('empty', model);
    return librarianProblem(isTooLong(said) ? 'tooLong' : isBlocked(said) ? 'refused' : 'stopped', model, said);
  }
  return /\S/.test(text) ? { text } : librarianProblem('empty', model);
}

// ── Where a model's questions go ──

/** Ollama lists the models it runs in its own cloud between those on disk. Only the name tells them apart. */
function isInOllamasCloud(model: ModelChoice): boolean { return model.model.endsWith(':cloud') || model.model.endsWith('-cloud'); }

/**
 * True when what it is asked stays on machines of your own. `ownServer` only counts for a model through OpenCode: whether the
 * server behind it is on a computer of your own, which OpenCodeModel.why says with 'own'.
 */
export function staysHome(model: ModelChoice, ownServer = false): boolean {
  switch (model.route.kind) {
    case 'server': return !isInOllamasCloud(model);
    case 'claude': return false;
    case 'openCode': return ownServer && !isInOllamasCloud(model);
  }
}

/** Where the text goes, for the screen. */
export function whereItGoes(model: ModelChoice, ownServer = false): string {
  switch (model.route.kind) {
    case 'server': return staysHome(model) ? 'Stays on your own machines' : "Goes to Ollama's cloud, through your own server";
    case 'claude': return 'Goes to Anthropic, with your Claude sign-in';
    case 'openCode':
      if (staysHome(model, ownServer)) return 'Stays on your own machines, through OpenCode';
      return ownServer ? "Goes to Ollama's cloud, through OpenCode and your own server" : `Goes to ${model.source}, through OpenCode`;
  }
}

/**
 * What goes along with every question and cannot be left out from here: what you wrote for that tool as standing instructions. Null
 * where there is no such thing, or where the app leaves it out.
 */
export function whatGoesAlong(model: ModelChoice, ownServer = false): string | null {
  if (model.route.kind !== 'openCode') return null;
  return `Your own standing instructions for OpenCode go along with each question${staysHome(model, ownServer) ? ', so picking the server itself is better, if it is in the list' : ''}`;
}

/** What a model on your own machine has to be loaded with, or a question does not fit into it. Null for one that runs elsewhere. */
export function whatItNeeds(model: ModelChoice, ownServer = false): string | null {
  return staysHome(model, ownServer) ? `Load it with a context of at least ${LIBRARIAN_CONTEXT.toLocaleString('en-US')} tokens` : null;
}

/** What a question costs, for the screen. Null where there is nothing to say, as on your own machines. No model here bills each word. */
export function whatItCosts(model: ModelChoice, ownServer = false): string | null {
  switch (model.route.kind) {
    case 'server': return null;
    case 'claude': return 'Counts towards your subscription';
    case 'openCode': return staysHome(model, ownServer) ? null : 'OpenCode lists no price for it';
  }
}
