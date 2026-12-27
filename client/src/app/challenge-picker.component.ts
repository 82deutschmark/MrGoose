/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: "Choose a challenge": every challenge on the Arena in plain groups (tutorials first, then paying now, coming
 *   soon, past contests), so nobody pastes an address. Shows the last list at once and refreshes it through the desktop
 *   app (window.mrgoose.playwright.challenges → electron/arena-catalog.cjs). Emits the picked row; the page that hosts it
 *   adds the challenge or opens the folder that already exists.
 * SRP/DRY check: Pass - uses the shared mg-dialog shell; adding a challenge stays in the Chat page.
 */
import { Component, computed, inject, model, output, signal, effect, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ContextStore } from './context.store';
import { ArenaChallenge } from './models';
import { isFolderOf } from './challenge-link';
import { DialogComponent } from './ui/dialog.component';

const KEY = 'mg.arenaChallenges.v1', FRESH_MS = 10 * 60 * 1000;
type Saved = { at: number; rows: ArenaChallenge[] };
const GROUPS: { id: ArenaChallenge['group']; title: string; note: string }[] = [
  { id: 'training', title: 'Tutorials and practice', note: 'For learning, whenever you like.' },
  { id: 'paying', title: 'Paying prizes now', note: '' },
  { id: 'soon', title: 'Not open yet', note: '' },
  { id: 'past', title: 'Past contests', note: 'Only the prize money is finished. You can still open them and practise.' },
];

@Component({
  selector: 'mg-challenge-picker',
  imports: [FormsModule, DialogComponent],
  template: `
    <mg-dialog [(open)]="open" title="Choose a challenge" width="min(720px, 94vw)">
      <div class="bar">
        <input type="search" [(ngModel)]="query" placeholder="Search" aria-label="Search challenges" autocomplete="off" spellcheck="false" />
        <button class="btn" type="button" (click)="refresh()" [disabled]="reading()">{{ reading() ? 'Reading the Arena…' : 'Refresh' }}</button>
      </div>
      @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
      @if (!rows().length && reading()) { <p class="empty" role="status">Reading the list from the Arena. Its browser window may open.</p> }
      @for (g of groups(); track g.id) {
        <section>
          <h3>{{ g.title }} <span>{{ g.rows.length }}</span></h3>
          @if (g.note) { <p class="note">{{ g.note }}</p> }
          @for (c of g.rows; track c.id) {
            <button class="line" type="button" (click)="choose(c)">
              <span class="name">{{ c.name }}</span>
              <span class="state" [class.done]="c.total && c.solved >= c.total">{{ progress(c) }}</span>
              <span class="facts">{{ facts(c) }}</span>
              <span class="mine">{{ added().has(c.id) ? 'In your list' : '' }}</span>
            </button>
          }
        </section>
      }
      @if (rows().length && !groups().length) { <p class="empty">Nothing matches “{{ query() }}”.</p> }
      <div class="foot"><button class="link" type="button" (click)="open.set(false); pasteLink.emit()">Not listed? Paste a link</button></div>
    </mg-dialog>
  `,
  styles: [`
    .bar { display: flex; gap: 8px; margin-bottom: 10px; }
    .bar input { flex: 1; min-width: 0; height: 36px; padding: 0 12px; border: 1px solid var(--border-strong); border-radius: 6px; background: var(--bg); color: var(--text); font: 14px var(--sans); }
    .bar input:focus-visible, .line:focus-visible { outline: 2px solid var(--lime); outline-offset: 1px; }
    section { margin-top: 16px; }
    h3 { margin: 0; font: 600 var(--fs-sm) var(--mono); letter-spacing: .04em; color: var(--text); }
    h3 span { color: var(--text-dim); font-weight: 400; }
    .note { margin: 3px 0 0; color: var(--text-dim); font-size: var(--fs-md); }
    .line { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 14px; width: 100%; margin-top: 6px; padding: 8px 10px; border: 0; border-bottom: 1px solid var(--border); border-radius: 4px; background: none; color: var(--text); text-align: left; cursor: pointer; font: 14px var(--sans); }
    .line:hover { background: var(--surface-3); }
    .name { font-weight: 550; overflow-wrap: anywhere; }
    .state, .mine { text-align: right; font-size: var(--fs-md); font-variant-numeric: tabular-nums; }
    .state { color: var(--text); }
    .state.done { color: var(--green); }
    .facts { color: var(--text-dim); font-size: var(--fs-md); }
    .mine { color: var(--lime); }
    .err { margin: 0 0 6px; color: var(--red); font-size: var(--fs-md); }
    .empty { color: var(--text-dim); }
    .foot { margin-top: 16px; }
  `],
})
export class ChallengePickerComponent {
  readonly open = model(false);
  readonly picked = output<ArenaChallenge>();
  readonly pasteLink = output<void>();
  private ctx = inject(ContextStore);

  readonly query = signal('');
  readonly reading = signal(false);
  readonly error = signal('');
  private readAt = 0;
  readonly rows = signal<ArenaChallenge[]>(this.saved());
  /** Arena challenges that already have a folder here, by the Arena's own id. */
  readonly added = computed(() => new Set(this.rows().filter(c => this.ctx.challenges().some(x => isFolderOf(x, c.url))).map(c => c.id)));
  readonly groups = computed(() => {
    const words = this.query().toLowerCase().split(/\s+/).filter(Boolean);
    const now = Date.now();   // a remembered list can be older than the end of a contest's prize money
    const found = this.rows().map(c => c.group === 'paying' && c.closesAt && c.closesAt <= now ? { ...c, group: 'past' as const } : c).filter(c => words.every(w => `${c.name} ${c.id}`.toLowerCase().includes(w)));
    // tutorials: the one last played first, finished ones last; everything else by date
    const rank = (c: ArenaChallenge) => c.total && c.solved >= c.total ? 2 : c.solved || c.lastPlayedAt ? 0 : 1;
    const order: Record<ArenaChallenge['group'], (a: ArenaChallenge, b: ArenaChallenge) => number> = {
      training: (a, b) => rank(a) - rank(b) || b.lastPlayedAt - a.lastPlayedAt || a.name.localeCompare(b.name),
      paying: (a, b) => (a.closesAt || Infinity) - (b.closesAt || Infinity) || 0, soon: (a, b) => (a.startsAt || Infinity) - (b.startsAt || Infinity) || 0,
      past: (a, b) => (b.closesAt || b.startsAt) - (a.closesAt || a.startsAt),
    };
    return GROUPS.map(g => ({ ...g, rows: found.filter(c => c.group === g.id).sort(order[g.id]) })).filter(g => g.rows.length);
  });

  constructor() {
    effect(() => { if (this.open()) untracked(() => { this.query.set(''); if (Date.now() - this.readAt > FRESH_MS) void this.refresh(); }); });
  }

  choose(c: ArenaChallenge) { this.open.set(false); this.picked.emit(c); }

  progress(c: ArenaChallenge) {
    if (!c.total) return c.entered ? 'You entered' : '';
    return c.solved >= c.total ? 'All solved' : c.solved ? `${c.solved} of ${c.total} solved` : 'Not started';
  }
  facts(c: ArenaChallenge) {
    const day = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    const count = (n: number, one: string) => n ? `${n} ${one}${n === 1 ? '' : 's'}` : '';
    const money = c.group === 'paying' ? `${c.prize} in prizes${c.closesAt ? ` until ${day(c.closesAt)}` : ''}`
      : c.group === 'soon' ? `${c.startsAt ? `Opens ${day(c.startsAt)}` : 'Opening date not announced'}${c.prize ? ` · ${c.prize} in prizes` : ''}`
      : c.group === 'past' ? (c.prize ? `${c.prize} prize money${c.judging ? ', being judged' : c.closesAt ? `, finished ${day(c.closesAt)}` : c.startsAt ? `, from ${day(c.startsAt)}` : ''}` : `No prize money${c.closesAt ? `, ran to ${day(c.closesAt)}` : ''}`)
      : c.difficulty ? c.difficulty[0].toUpperCase() + c.difficulty.slice(1) : '';
    return [money, count(c.scenarios, 'scenario'), count(c.models, 'model')].filter(Boolean).join(' · ');
  }

  async refresh() {
    const read = window.mrgoose?.playwright?.challenges;
    if (!read || this.reading()) return;
    this.reading.set(true); this.error.set('');
    try {
      const r = await read();
      if (r.ok && r.result) {
        this.rows.set(r.result); this.readAt = Date.now();
        try { localStorage.setItem(KEY, JSON.stringify({ at: this.readAt, rows: r.result } satisfies Saved)); } catch { /* shown, just not remembered */ }
      } else this.error.set((r.note || 'Could not read the list from the Arena.') + (this.rows().length ? ' This is the last list.' : ''));
    } catch { this.error.set('Could not read the list from the Arena.'); }
    finally { this.reading.set(false); }
  }

  private saved(): ArenaChallenge[] {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) || 'null') as Saved | null;
      if (v && Array.isArray(v.rows)) { this.readAt = Number(v.at) || 0; return v.rows; }
    } catch { /* read again */ }
    return [];
  }
}
