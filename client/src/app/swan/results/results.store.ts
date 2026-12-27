/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The attempts saved on this computer: the folder, the competitions in it, the rows of the open one with search and filters,
 *          and the picked one in full. Reads only, through the backend. Ported from ResultsModel in ResultsView.swift.
 * SRP/DRY check: Pass - the databases are the backend's ArenaResults, a row becomes a detail in core/attempt-detail.ts. Folding
 *          capitals and accents is the Library's `plain`, which the list of past attempts uses too.
 */
import { Injectable, Injector, computed, inject, signal } from '@angular/core';
import type { Outcome, PastAttempt, ResultsFolder, RunDetail, RunSummary } from '../contracts';
import { fromSaved } from '../core/attempt-detail';
import { compareNaturally } from '../core/characters';
import { SWAN_BACKEND, SWAN_BRIDGE, SWAN_PAST } from '../desk/tokens';
import { plain } from '../library/library-index';

export interface RunFilter { scenario: string; outcome: Outcome | ''; query: string; }

/** The search looks in the model, the title, the scenario's code and the text. */
export function filterRuns(runs: RunSummary[], { scenario, outcome, query }: RunFilter): RunSummary[] {
  const wanted = plain(query.trim());
  return runs.filter(run => (!scenario || run.scenario === scenario) && (!outcome || run.outcome === outcome)
    && (!wanted || [run.model, run.title, run.scenario, run.preview].some(text => plain(text).includes(wanted))));
}

/** The one being worked on opens by itself. */
export function changedLast({ competitions, changed }: ResultsFolder): string {
  return competitions.reduce((best, name) => (!best || Date.parse(changed[name] ?? '') > Date.parse(changed[best] ?? '') ? name : best), '');
}

@Injectable({ providedIn: 'root' })
export class ResultsStore {
  private readonly injector = inject(Injector);
  private readonly backend = inject(SWAN_BACKEND);

  private readonly place = signal<ResultsFolder | null>(null);
  private readonly rows = signal<RunSummary[]>([]);
  private readonly whole = signal<{ id: string; detail: RunDetail } | null>(null);
  private readonly picked = signal<string | null>(null);
  private readonly open = signal('');
  readonly competition = this.open.asReadonly();
  readonly problem = signal<string | null>(null);

  readonly scenario = signal('');
  readonly outcome = signal<Outcome | ''>('');
  readonly query = signal('');

  /** False until the folder was looked at. */
  readonly isRead = computed(() => this.place() !== null);
  readonly folder = computed(() => this.place()?.folder ?? null);
  readonly competitions = computed(() => this.place()?.competitions ?? []);
  /** When the open one changed last. */
  readonly saved = computed(() => this.place()?.changed[this.competition()] ?? null);
  readonly scenarios = computed(() => [...new Set(this.rows().map(run => run.scenario))].filter(Boolean).sort(compareNaturally));
  readonly shown = computed((): PastAttempt[] => {
    const scenario = this.scenarios().includes(this.scenario()) ? this.scenario() : '';
    return filterRuns(this.rows(), { scenario, outcome: this.outcome(), query: this.query() }).map(summary => ({ summary, challenge: this.competition() }));
  });
  /** One that is filtered out is let go. */
  readonly selected = computed(() => this.shown().find(run => run.summary.id === this.picked())?.summary ?? null);
  readonly detail = computed(() => { const whole = this.whole(); return whole && whole.id === this.selected()?.id ? whole.detail : null; });

  private readingRows: AbortController | null = null;
  private readingWhole: AbortController | null = null;

  /** On opening the screen and whenever the window comes forward: what was saved meanwhile shows by itself. */
  async look(): Promise<void> {
    const answer = await this.backend.call('GET /api/swan/results', null, null);
    if ('problem' in answer) { this.problem.set(answer.problem); return; }
    void this.injector.get(SWAN_PAST).refresh();
    await this.took(answer);
  }

  async chooseFolder(): Promise<void> {
    const chosen = await this.injector.get(SWAN_BRIDGE).files.choose({ title: 'Choose the folder that contains competitions/<name>/arena.db', what: 'folder' });
    if ('problem' in chosen) { this.problem.set(chosen.problem); return; }
    const [folder] = chosen.files;
    if (!folder) return;
    const answer = await this.backend.call('PUT /api/swan/results', null, { folder: folder.path });
    if ('problem' in answer) { this.problem.set(answer.problem); return; }
    void this.injector.get(SWAN_PAST).refresh();
    await this.took(answer);
  }

  private async took(place: ResultsFolder): Promise<void> {
    const isOther = place.folder !== this.folder();
    this.place.set(place);
    this.problem.set(null);
    if (!isOther && place.competitions.includes(this.competition())) await this.readRows();
    else await this.show(changedLast(place));
  }

  /** The old rows go now, so they never stand under the new name when the new one cannot be read. */
  async show(competition: string): Promise<void> {
    this.open.set(competition);
    this.rows.set([]);
    this.whole.set(null);
    this.picked.set(null);
    this.scenario.set('');
    await this.readRows();
  }

  private async readRows(): Promise<void> {
    this.readingRows?.abort();
    const competition = this.competition();
    if (!competition) return;
    const reading = this.readingRows = new AbortController();
    const answer = await this.backend.call('GET /api/swan/results/{competition}/runs', { competition }, null, reading.signal);
    if (reading.signal.aborted) return;
    if ('problem' in answer) { this.problem.set(answer.problem); return; }
    this.rows.set(answer.runs);
    this.problem.set(null);
    const picked = this.selected();
    if (picked) await this.readWhole(picked.id);
  }

  async select(id: string): Promise<void> {
    if (id === this.picked()) return;
    this.picked.set(id);
    await this.readWhole(id);
  }

  /** What is showing stays up while the same attempt is read again, so coming back keeps one's place. */
  private async readWhole(id: string): Promise<void> {
    this.readingWhole?.abort();
    const reading = this.readingWhole = new AbortController();
    const answer = await this.backend.call('GET /api/swan/results/{competition}/runs/{id}', { competition: this.competition(), id }, null, reading.signal);
    if (reading.signal.aborted) return;
    if ('problem' in answer) this.problem.set(answer.problem);
    else this.whole.set({ id, detail: fromSaved(answer) });
  }
}
