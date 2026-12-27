/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: All past attempts in one list: those in the results folder, which are only read, and those the page of the Arena showed, which
 *          are remembered in data/swan/attempts.json. Also the whole text of one attempt, from whichever of the two knows more.
 * SRP/DRY check: Pass - PastAttempts.swift and the list of PastModel.swift. The joining is past-rules.ts, what is in hand past.store.ts.
 */
import { Injectable, Injector, computed, inject, signal } from '@angular/core';
import type { Answer, PastAttempt, RunDetail, StoredAttempt } from '../contracts';
import { fromSaved } from '../core/attempt-detail';
import { SWAN_BACKEND, SWAN_BRIDGE, SWAN_DESK } from '../desk/tokens';
import { SavedDocument } from '../library/saved-document';
import { fitsAttempts, joinAttempts, searchTextOf, worthKeeping } from './past-rules';

@Injectable({ providedIn: 'root' })
export class PastAttemptsStore {
  private readonly injector = inject(Injector);
  private readonly backend = inject(SWAN_BACKEND);
  private readonly kept = signal<ReadonlyMap<string, StoredAttempt>>(new Map());
  private readonly saved = signal<PastAttempt[]>([]);
  private competitions: string[] = [];

  private readonly file = new SavedDocument({
    documents: inject(SWAN_BRIDGE).documents, name: 'attempts', wait: 2000, fits: fitsAttempts, value: () => [...this.kept().values()],
    words: {
      unread: 'Your earlier attempts could not be read, so nothing will be saved over them.',
      misshapen: 'Your earlier attempts could not be read. They will be kept under another name when new ones come in.',
      aside: file => `Your earlier attempts could not be read. They were kept as ${file}, and a new list was started.`, unsaved: 'Your attempts could not be kept',
    },
  });
  readonly fileProblem = this.file.problem;
  /** The results folder could not be read, so only remembered attempts are listed. */
  readonly folderProblem = signal<string | null>(null);

  readonly list = computed(() => joinAttempts(this.saved(), [...this.kept().values()].map(one => one.attempt)));
  /** What the search looks through, by the attempt's id. */
  readonly searchTexts = computed(() => new Map(this.list().map(({ summary }) => [summary.id, searchTextOf(summary)])));
  /** False until the list was read once, so "nothing yet" is not said too early. */
  readonly hasRead = signal(false);
  private reading: Promise<void> = Promise.resolve();
  private readings = 0;

  constructor() {
    const remembered = this.file.start(saved => this.kept.set(new Map(saved.map(one => [one.attempt.summary.id, one]))));
    this.reading = Promise.all([remembered, this.refresh()]).then(() => this.hasRead.set(true));
    // The Desk may still be being made.
    queueMicrotask(() => this.injector.get(SWAN_DESK).onSave(() => this.file.save()));
  }

  /** Resolves once the first reading is over. */
  whenRead(): Promise<void> { return this.reading; }

  /** Reads the results folder again. A newer reading replaces one that is still under way. */
  async refresh(): Promise<void> {
    const mine = ++this.readings;
    const folder = await this.backend.call('GET /api/swan/results', null, null);
    if (mine !== this.readings) return;
    if ('problem' in folder) return this.folderProblem.set(folder.problem);
    const answers = await Promise.all(folder.competitions.map(async competition => ({
      competition, answer: await this.backend.call('GET /api/swan/results/{competition}/runs', { competition }, null),
    })));
    if (mine !== this.readings) return;
    this.competitions = folder.competitions;
    this.folderProblem.set(answers.flatMap(({ competition, answer }) => ('problem' in answer ? [`${competition}: ${answer.problem}`] : [])).join('\n') || null);
    this.saved.set(answers.flatMap(({ competition, answer }) => ('problem' in answer ? [] : answer.runs.map(summary => ({ summary, challenge: competition })))));
  }

  /** The Arena screen has just read these from the page. */
  remember(attempts: StoredAttempt[]): void {
    this.file.whenRead(() => {
      const kept = new Map(this.kept());
      let isChanged = false;
      for (const fresh of attempts) {
        const { id } = fresh.attempt.summary, keep = worthKeeping(fresh, kept.get(id));
        if (keep) { kept.set(id, keep); isChanged = true; }
      }
      if (!isChanged) return;
      this.kept.set(kept);
      this.file.saveSoon();
    });
  }

  async detail({ summary, challenge }: PastAttempt): Promise<Answer<RunDetail>> {
    await this.reading;
    const kept = this.kept().get(summary.id)?.detail;
    if (!this.competitions.includes(challenge)) return kept ?? NOT_FOUND;
    const answer = await this.backend.call('GET /api/swan/results/{competition}/runs/{id}', { competition: challenge, id: summary.id }, null);
    if ('problem' in answer) return kept ?? NOT_FOUND;
    const saved = fromSaved(answer);
    // A saved copy without judge's notes may be from before the result was in.
    return saved.criteria.length ? saved : kept ?? saved;
  }

  forgetProblem(): void { this.file.forgetProblem(); }
}

const NOT_FOUND = { problem: 'The text of this attempt could not be found.' };
