/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Runs translations for Scripts, one language after another, each on a card of its own. The operator's own model is
 *          asked through SWAN_MODELS, as the translator. Google is asked only by its own button, for the one lit language, and
 *          rests ten minutes once it refused. Nothing here runs by itself. Ported from ScriptsModel in ScriptsView.swift.
 * SRP/DRY check: Pass - running and stopping. Google's pieces are google-translation.ts, the wording for a model is
 *          script-languages.ts, which models there are and in what order they are asked is the ModelsStore's.
 */
import { DestroyRef, Injectable, Injector, computed, inject, signal, untracked } from '@angular/core';
import type { AnswerPart, AskHandle, ModelChoice, ModelId, Origin, SwanModels } from '../contracts';
import { SWAN_BACKEND, SWAN_ENGINE, SWAN_MODELS } from '../desk/tokens';
import { kept } from '../kit/kept';
import { modelId } from '../models/roles';
import { googleTranslation } from './google-translation';
import { ScriptAnswersStore, type ScriptAnswer } from './script-answers.store';
import { translationRequest } from './script-languages';
import { ScriptsStore, type ScriptTarget } from './scripts.store';

const GOOGLE = 'google';
const REST = 10 * 60 * 1000;
/** Without a server's temperature a translation is worded less freely, and the card says why. */
const NOT_SAMPLED = {
  server: ", at its server's own settings because it refused the temperature",
  claude: ', at its own settings, because Claude Code takes no temperature',
  openCode: ', at its own settings, because OpenCode takes no temperature',
};

/** What came back for one card, when it was not a translation. */
type Failure = string | null;

@Injectable({ providedIn: 'root' })
export class ScriptTranslator {
  /** The model store may need others in turn, so it is fetched when it is used, and outside whatever is being worked out. */
  private readonly injector = inject(Injector);
  private readonly engine = inject(SWAN_ENGINE);
  private readonly backend = inject(SWAN_BACKEND);
  private readonly scripts = inject(ScriptsStore);
  private readonly answers = inject(ScriptAnswersStore);

  /** "" is the translator, or the main model when there is none; otherwise the id of another model. */
  private readonly chosen = kept<ModelId>('scripts.service', '');
  /** Google refused not long ago. Asking again too soon is what gets a whole address shut out for hours. */
  private readonly rest = kept<number | null>('scripts.googleRestsUntil', null);
  private readonly now = signal(Date.now());
  private readonly run = signal<AbortController | null>(null);
  private asked: AskHandle | null = null;
  private alarm: ReturnType<typeof setTimeout> | undefined;

  readonly service = computed(() => this.chosen());
  readonly running = computed(() => this.run() !== null);
  readonly choices = computed(() => this.models.choices());
  /** Who translates when nothing else is chosen here, and whether that is the translator or only the main model. */
  readonly usualModel = computed(() => {
    const translator = this.models.translator(), model = translator ?? this.models.main();
    return model && { model, isTranslator: translator !== null };
  });
  /** False when there is no model to ask at all. */
  readonly hasModel = computed(() => this.chosen() !== '' || this.usualModel() !== null || this.models.fallback() !== null);
  /** When Google can be asked again, or null while it does not rest. */
  readonly restsUntil = computed(() => { const until = this.rest(); return until !== null && until > this.now() ? until : null; });

  private readonly canAsk = computed(() => !this.running() && this.scripts.limit() !== null && this.scripts.hasText());
  readonly canTranslate = computed(() => this.canAsk() && this.hasModel() && this.scripts.translatable().length > 0);
  readonly canAskGoogle = computed(() => this.canAsk() && !this.hasModel() && this.scripts.lit() !== null && this.restsUntil() === null);

  constructor() {
    this.wakeLater();
    inject(DestroyRef).onDestroy(() => { clearTimeout(this.alarm); this.stop(); });
  }

  private get models(): SwanModels { return untracked(() => this.injector.get(SWAN_MODELS)); }

  choose(service: ModelId): void { this.chosen.set(service); }

  /** Asks the operator's own model for every picked script, one after another: one model answers fastest undisturbed. */
  async translate(origin: Origin | null): Promise<void> {
    if (!this.canTranslate()) return;
    const first = this.choices().find(choice => modelId(choice) === this.chosen());
    if (this.chosen() && !first) { this.scripts.say('That model is not available right now. Pick another.'); return; }
    const asked = first ?? this.usualModel()?.model ?? this.models.fallback();
    await this.runAll(this.scripts.translatable(), asked ? modelId(asked) : '', origin, (text, target, card) => this.askModel(text, target, card, first));
  }

  /** Asks Google for one language, the lit one. */
  async askGoogle(origin: Origin | null): Promise<void> {
    const lit = this.scripts.lit();
    if (!this.canAskGoogle() || !lit) return;
    await this.runAll([lit], GOOGLE, origin, async (text, { language }, card, signal) => {
      this.answers.change(card.id, { maker: 'Asking Google' });
      const answer = await googleTranslation(text, language, this.engine, this.backend, signal);
      if ('problem' in answer) {
        if (answer.refused) this.restFrom(Date.now());
        return answer.problem;
      }
      this.answers.change(card.id, { text: answer.text, maker: 'Translated by Google' });
      return null;
    });
  }

  stop(): void {
    this.run()?.abort();
    this.asked?.stop();
  }

  private async runAll(targets: ScriptTarget[], service: string, origin: Origin | null,
    ask: (text: string, target: ScriptTarget, card: ScriptAnswer, signal: AbortSignal) => Promise<Failure>): Promise<void> {
    const text = this.scripts.text(), limit = this.scripts.limit() ?? 0;
    if (Array.from(text).length > limit) {
      this.scripts.say(`That is longer than ${limit.toLocaleString('en-US')} characters, the most one translation takes.`);
      return;
    }
    this.scripts.say(null);
    const run = new AbortController();
    this.run.set(run);
    try {
      for (const target of targets) {
        await this.runOne(target, text, service, origin, card => ask(text, target, card, run.signal), run.signal);
        if (run.signal.aborted) break;
      }
    } finally {
      this.run.set(null);
    }
  }

  private async runOne({ script, language }: ScriptTarget, text: string, service: string, origin: Origin | null,
    ask: (card: ScriptAnswer) => Promise<Failure>, signal: AbortSignal): Promise<void> {
    const isSame = (card: ScriptAnswer) => card.language?.code === language.code && card.service === service && card.source === text && isSameOrigin(card.origin, origin);
    // Google is not asked the same thing twice: that card comes up again, and closing it first asks afresh. An own model is asked
    // every time, because it runs hot and words each answer differently.
    const before = service === GOOGLE ? this.answers.list().find(card => isSame(card) && card.problem === null) : undefined;
    if (before) { this.answers.toTop(before.id); return; }
    this.answers.remove(card => isSame(card) && card.problem !== null);
    const [card] = this.answers.add([{ script, language, source: text, service, origin, maker: 'Asking', working: true }]);
    const failure = await ask(card);
    const problem = failure !== null && signal.aborted ? 'Stopped' : failure;
    const hasText = this.answers.list().find(one => one.id === card.id)?.text;
    this.answers.change(card.id, { working: false, problem, ...(problem !== null && !hasText ? { maker: 'Not translated' } : {}) });
  }

  private async askModel(text: string, { language }: ScriptTarget, card: ScriptAnswer, first?: ModelChoice): Promise<Failure> {
    let written = '', credit = '', speaker: ModelChoice | null = null, failure: Failure = null;
    const onPart = (part: AnswerPart) => {
      switch (part.type) {
        case 'loading': this.answers.change(card.id, { maker: `Loading ${part.model.name}, which can take minutes` }); break;
        case 'speaker':
          speaker = part.model;
          credit = `Translated by ${part.model.name} on ${part.model.source}${part.byFallback || part.passedOver ? ', stepping in' : ''}`;
          this.answers.change(card.id, { maker: `Asking ${part.model.name}` });
          break;
        case 'text': {
          written += part.text;
          const soFar = written.trim();
          // Filed under who really answered, not under who was asked first.
          if (soFar) this.answers.change(card.id, { text: soFar, maker: credit, ...(speaker ? { service: modelId(speaker) } : {}) });
          break;
        }
        case 'end':
          if (written.trim() && speaker && !part.sampled) this.answers.change(card.id, { maker: credit + NOT_SAMPLED[speaker.route.kind] });
          failure = part.outcome === 'stopped' ? 'Stopped' : part.outcome === 'failed' ? part.problem ?? 'The model did not answer.'
            : written.trim() ? null : 'The model sent no translation.';
          break;
      }
    };
    this.asked = this.models.ask({
      messages: [{ id: crypto.randomUUID(), role: 'user', text: translationRequest(text, language), reasoning: '' }],
      as: 'translator', onPart, ...(first ? { first } : {}),
    });
    await this.asked.finished;
    this.asked = null;
    return failure;
  }

  // ── Google's rest ──

  private restFrom(start: number): void {
    this.rest.set(start + REST);
    this.now.set(start);
    this.wakeLater();
  }

  /** So that the button wakes by itself when the rest is over. */
  private wakeLater(): void {
    clearTimeout(this.alarm);
    const until = this.rest();
    if (until === null || until <= Date.now()) return;
    this.alarm = setTimeout(() => {
      this.now.set(Date.now());
      this.wakeLater();
    }, until - Date.now() + 50);
  }
}

function isSameOrigin(one: Origin | null, other: Origin | null): boolean { return one === other || JSON.stringify(one) === JSON.stringify(other); }
