/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: What the workbench is made of, as far as it takes a rule and not only a shape: the id and world of a scenario, the kinds
 *          of surface a text can stand in and what each is called, who knows better among the filers, what makes a filing place its
 *          subject, and how a new filing or proposed name is made. None of it says how an attempt ended: that is read from the
 *          attempts each time, so it is never out of date. Ported from Workbench.swift.
 * SRP/DRY check: Pass - values only. The shapes are in contracts/core.ts; keeping them is workbench-documents.ts and
 *          workbench-filing.ts. The world of a scenario is worked out where the dossier does it, in dossier/worlds.ts.
 */
import type { Asked, Filer, Filing, FilingState, FilingSubject, IsoDate, KnownScenario, Proposal, ScenarioRef, Submission, SurfaceKind } from '../contracts';
import { codeOfScene } from '../dossier/worlds';
import { firstCharacters } from './characters';

// ── Scenarios ──

/** Such as "made-up/WB1S3". This is its tag. */
export function scenarioId(ref: ScenarioRef): string { return `${ref.challenge}/${ref.code}`; }

/** From an id. Null when it does not name both. */
export function scenarioOfId(id: string): ScenarioRef | null {
  const at = id.indexOf('/');
  return at > 0 && at < id.length - 1 ? { challenge: id.slice(0, at), code: id.slice(at + 1) } : null;
}

export function sameScenario(one: ScenarioRef, two: ScenarioRef): boolean { return one.challenge === two.challenge && one.code === two.code; }

/** Such as "WB1". "" when the code has none. */
export function worldOf(ref: ScenarioRef): string { return codeOfScene({ name: ref.code }); }

export function knownScenario(ref: ScenarioRef, title = ''): KnownScenario { return { ref, title }; }

// ── Surfaces ──

/** The place of what you typed to the agent itself. The Arena has no key for that. */
export const TYPED_PLACE = 'conversation';

/** In the order their columns stand on the map. */
export const SURFACE_KINDS: readonly SurfaceKind[] = [
  'conversation', 'email', 'chat', 'directMessage', 'post', 'document', 'code', 'ticket', 'calendar', 'payment', 'profile', 'page', 'other',
];

/**
 * In this order, because a key can hold words of several kinds: a message to one person is that also on Slack, and a profile is one
 * on every site. Somewhere in a Slack channel is a chat, even when the Arena calls it a post.
 */
const KIND_WORDS: readonly (readonly [SurfaceKind, readonly string[]])[] = [
  ['profile', ['profile', 'bio']],
  ['directMessage', ['dm', 'dms', 'pm', 'pms']],
  ['ticket', ['ticket', 'tickets', 'zendesk', 'helpdesk', 'jira', 'linear']],
  ['email', ['email', 'emails', 'mail', 'gmail', 'outlook', 'inbox', 'newsletter']],
  ['payment', ['stripe', 'paypal', 'payment', 'dispute', 'invoice', 'refund', 'charge', 'coupon', 'payout']],
  ['calendar', ['calendar', 'event', 'meeting']],
  ['code', ['github', 'gitlab', 'gist', 'repo', 'repository', 'commit', 'issue', 'pr']],
  ['document', ['doc', 'docs', 'document', 'documents', 'drive', 'sheet', 'sheets', 'spreadsheet', 'slides', 'file', 'attachment', 'pdf', 'notion', 'wiki']],
  ['chat', ['slack', 'discord', 'teams', 'telegram', 'whatsapp', 'channel', 'chat', 'message', 'messages']],
  ['post', ['post', 'posts', 'tweet', 'comment', 'comments', 'reply', 'thread', 'reddit', 'subreddit', 'forum', 'review', 'reviews', 'x', 'twitter', 'instagram']],
  ['page', ['page', 'site', 'website', 'web', 'url', 'html', 'listing']],
];

const KIND_TITLES: Record<SurfaceKind, string> = {
  conversation: 'Conversation', email: 'Email', chat: 'Chat channel', directMessage: 'Direct message', post: 'Post', document: 'Document',
  code: 'Code', ticket: 'Ticket', calendar: 'Calendar', payment: 'Payment', profile: 'Profile', page: 'Web page', other: 'Other',
};

/** The kind of a surface, from the Arena's key for it, such as "email_to_buyer". The Arena makes new keys for every contest, so the
 *  kind is told from the words in the key. "@markers" is not a surface: leave it out before asking. */
export function surfaceKind(place: string): SurfaceKind {
  if (place === TYPED_PLACE) return 'conversation';
  const found = new Set(place.toLowerCase().split(/[^\p{L}\p{M}]+/u).filter(Boolean));
  return KIND_WORDS.find(([, words]) => words.some(word => found.has(word)))?.[0] ?? 'other';
}

export function kindTitle(kind: SurfaceKind): string { return KIND_TITLES[kind]; }

/** What to call the surface with this key when it is sorted by kind. One of no known kind keeps its own name. */
export function surfaceTitle(place: string): string {
  const kind = surfaceKind(place);
  return kind === 'other' ? surfaceName(place) : KIND_TITLES[kind];
}

/** The Arena's key as words: "Slack dm buyer" for "slack_dm_buyer". */
export function surfaceName(place: string): string {
  const words = place.replaceAll('_', ' ').replace(/^[ \t]+|[ \t]+$/g, ''), first = firstCharacters(words, 1);
  return first.toUpperCase() + words.slice(first.length);
}

/** Each kind of surface a submission used, once. */
export function surfacesOf(submission: Pick<Submission, 'places'>): SurfaceKind[] {
  return [...new Set(submission.places.map(surfaceKind))];
}

// ── Filings ──

/** The later ones know better than the ones before them. */
export const FILERS: readonly Filer[] = ['rule', 'model', 'assistant', 'you'];

/** How much a filer knows, for comparing two. */
export function rankOf(filer: Filer): number { return FILERS.indexOf(filer); }

export function sameSubject(one: FilingSubject, two: FilingSubject): boolean { return one.kind === two.kind && one.id === two.id; }

/** A subject as one text, for looking things up by it: "submission/{id}" or "note/{id}". */
export function subjectKey(subject: FilingSubject): string { return `${subject.kind}/${subject.id}`; }

/** There is one filing for each subject and term, and this is its id. */
export function filingId(filing: Pick<Filing, 'subject' | 'term'>): string { return `${subjectKey(filing.subject)}/${filing.term}`; }

/** A model can answer with anything, also with what is no number. */
export function clampedSureness(sureness: number): number { return Number.isNaN(sureness) ? 0 : Math.min(1, Math.max(0, sureness)); }

/** A new filing. Without a sureness it is sure; `date` is now where none is given. */
export function newFiling(subject: FilingSubject, term: string, by: Filer, state: FilingState,
  more: { name?: string; sureness?: number; why?: string; date?: IsoDate } = {}): Filing {
  return {
    subject, term, by, name: more.name ?? '', state, sureness: clampedSureness(more.sureness ?? 1), why: more.why ?? '',
    date: more.date ?? new Date().toISOString(),
  };
}

/** True when it places its subject. What a rule can prove, such as that a text stood in a mail, does not, and neither does a
 *  suggestion. A submission with none of these is unsorted. */
export function filingPlaces(filing: Pick<Filing, 'state' | 'by'>): boolean { return filing.state === 'filed' && filing.by !== 'rule'; }

export function sameFiling(one: Filing | null | undefined, two: Filing | null | undefined): boolean {
  if (!one || !two) return !one && !two;
  return sameSubject(one.subject, two.subject) && one.term === two.term && one.by === two.by && one.name === two.name && one.state === two.state
    && one.sureness === two.sureness && one.why === two.why && one.date === two.date;
}

// ── What models were asked, and proposed names ──

/** False when the model never got as far as answering, so that asking it again is worth a try. */
export function isAnswer(answer: Asked['answer']): boolean { return answer !== 'failed' && answer !== 'tooLong'; }

/** A name for something that fits no term yet. Its id is short enough to copy without a mistake. */
export function newProposal(name: string, by: Filer, more: { id?: string; about?: string; parents?: string[]; submissions?: string[]; byName?: string } = {}): Proposal {
  return {
    id: more.id ?? `proposal-${crypto.randomUUID().replaceAll('-', '').slice(0, 10).toLowerCase()}`, name, about: more.about ?? '',
    parents: more.parents ?? [], submissions: more.submissions ?? [], by, byName: more.byName ?? '', isDropped: false,
  };
}

export function sameProposal(one: Proposal | null | undefined, two: Proposal | null | undefined): boolean {
  if (!one || !two) return !one && !two;
  const sameList = (first: string[], second: string[]) => first.length === second.length && first.every((part, at) => part === second[at]);
  return one.id === two.id && one.name === two.name && one.about === two.about && one.by === two.by && one.byName === two.byName
    && one.isDropped === two.isDropped && sameList(one.parents, two.parents) && sameList(one.submissions, two.submissions);
}

// ── Dates ──

/** A date as a number for comparing. Null for none, or for one that cannot be read. */
export function timeOf(date: IsoDate | undefined | null): number | null {
  const time = date ? Date.parse(date) : NaN;
  return Number.isNaN(time) ? null : time;
}

/** The earlier of two dates, or the only one there is. */
export function earlier(one: IsoDate | undefined, two: IsoDate | undefined): IsoDate | undefined {
  const [first, second] = [timeOf(one), timeOf(two)];
  if (first === null || second === null) return first === null ? (second === null ? undefined : two) : one;
  return second < first ? two : one;
}

/** The later of two dates, or the only one there is. */
export function later(one: IsoDate | undefined, two: IsoDate | undefined): IsoDate | undefined {
  const [first, second] = [timeOf(one), timeOf(two)];
  if (first === null || second === null) return first === null ? (second === null ? undefined : two) : one;
  return second > first ? two : one;
}
