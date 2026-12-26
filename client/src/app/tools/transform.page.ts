/*
 * Author: Claude Opus 5.6
 * Date: 26-Dec-2026
 * PURPOSE: The Transform screen: text in, a chain of transforms, live result, and a board with every transform at once.
 *          Uses DashEngine to run, search and find what would change the text; TransformChain for editing the chain;
 *          ToolTextStore for the text. Text is never trimmed or normalised: results may hold markers and invisible
 *          characters. Ported from the Transform screen of Swan Singer.
 * SRP/DRY check: Pass - screen only; chain editing is transform-chain.ts, result actions are the shared mg-text-actions.
 */
import { Component, ElementRef, OnInit, computed, effect, inject, signal, viewChild } from '@angular/core';
import { ChainRun, ChainStep, DashEngine } from './dash-engine';
import { TextActionsComponent } from './text-actions.component';
import { ToolTextStore, remembered } from './tool-text.store';
import { TransformChain } from './transform-chain';

const RUN_DELAY_MS = 60;
/** Finding what would do nothing tries every transform on the main thread, so it waits for a pause in typing... */
const AVAILABLE_DELAY_MS = 250;
/** ...and is skipped for long text, where it would freeze the window. Every name then stays at full strength. */
const AVAILABLE_MAX_LENGTH = 20_000;

@Component({
  selector: 'mg-transform',
  imports: [TextActionsComponent],
  host: { '(document:keydown)': 'shortcut($event)' },
  template: `
    <div class="page">
      <header class="page-head">
        <h1>Transform</h1>
        <p class="sub">Type or paste text, then click a name below. Click another name to swap the lit step, or Shift-click to add one after it.</p>
      </header>

      @if (engine.problem(); as problem) {
        <div class="card row" role="alert">
          <span class="problem grow">{{ problem }}</span>
          <button class="btn" type="button" (click)="start()">Try again</button>
        </div>
      }

      <div class="texts">
        <div>
          <label class="label-mono" for="transform-input">Your text</label>
          <textarea id="transform-input" class="textarea" dir="auto" spellcheck="false" placeholder="Type or paste text here"
            [value]="store.transform()" (input)="store.transform.set($any($event.target).value)"></textarea>
        </div>
        <div>
          <label class="label-mono" for="transform-output">Result</label>
          <textarea id="transform-output" class="textarea" dir="auto" spellcheck="false" readonly [value]="output()"></textarea>
          <mg-text-actions from="transform" [text]="output()" />
        </div>
      </div>

      <section class="strip" aria-label="Chain">
        <div class="steps">
          @for (step of chain.steps(); track $index; let index = $index, first = $first, last = $last) {
            <div class="step" [class.lit]="chain.lit() === index" [class.failed]="failure()?.stepIndex === index">
              <div class="step-row">
                <button class="name" type="button" [attr.aria-pressed]="chain.lit() === index" title="Light this step, so the next click swaps it"
                  (click)="chain.light(index)">{{ index + 1 }}. {{ byId().get(step.id)?.label ?? step.id }}</button>
                <button class="tiny" type="button" title="Move left" aria-label="Move left" [disabled]="first" (click)="chain.move(index, -1)">←</button>
                <button class="tiny" type="button" title="Move right" aria-label="Move right" [disabled]="last" (click)="chain.move(index, 1)">→</button>
                <button class="tiny" type="button" title="Remove" aria-label="Remove" (click)="chain.remove(index)">×</button>
              </div>
              @if (byId().get(step.id)?.param; as param) {
                <label class="param" [title]="param.hint">{{ param.label }}
                  <input class="input" type="text" spellcheck="false" autocomplete="off" [value]="step.param ?? param.default" [placeholder]="param.default"
                    (input)="chain.setParam(index, $any($event.target).value)" (blur)="chain.endTyping()" />
                </label>
                <div class="hint">{{ param.hint }}</div>
              }
              @if (failure(); as failed) {
                @if (failed.stepIndex === index) { <div class="problem" role="alert">{{ failed.message }}</div> }
              }
            </div>
          }
          <button class="step plus" type="button" [class.lit]="chain.adding()" [attr.aria-pressed]="chain.adding()"
            title="Each click adds a step (Ctrl+K)" aria-label="Add steps" (click)="chain.lightAdd()">+</button>
        </div>
        <div class="row">
          <input #filterBox class="input filter" type="text" spellcheck="false" autocomplete="off" placeholder="Filter transforms (Ctrl+L)" aria-label="Filter transforms"
            [value]="query()" (input)="query.set($any($event.target).value)" (keydown.escape)="query.set('')" />
          <button class="btn" type="button" [disabled]="!chain.canUndo()" (click)="chain.undo()">Undo</button>
          <button class="btn" type="button" [disabled]="!chain.canRedo()" (click)="chain.redo()">Redo</button>
          <button class="btn" type="button" [disabled]="!chain.steps().length" (click)="chain.clear()">Clear chain</button>
        </div>
      </section>

      <section class="board" aria-label="All transforms">
        @for (group of board(); track group.name) {
          <div class="group">
            <h2>{{ group.name }}</h2>
            <div class="names">
              @for (transform of group.transforms; track transform.id) {
                <button type="button" [class.current]="transform.id === litId()" [class.faint]="isFaint(transform.id)" [class.has-param]="transform.param"
                  [attr.aria-pressed]="transform.id === litId()" [title]="transform.note" (click)="chain.pick(transform.id, $event.shiftKey)">{{ transform.label }}</button>
              }
            </div>
          </div>
        } @empty {
          @if (!engine.problem()) { <p class="muted">{{ ready() ? 'No transform matches that.' : 'Loading transforms…' }}</p> }
        }
      </section>
    </div>
  `,
  styles: [`
    .page { max-width: 1600px; }
    .texts { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .texts > div { min-width: 0; }
    .texts .textarea { height: 180px; margin: 4px 0 6px; white-space: pre-wrap; }
    .strip { position: sticky; top: 0; z-index: 5; margin: 10px 0; padding: 10px 0; background: var(--bg); border-bottom: 1px solid var(--border-strong); }
    .steps { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 6px; max-height: 34vh; overflow-y: auto; margin-bottom: 8px; }
    .step { max-width: 280px; padding: 4px 6px; background: var(--surface-2); border: 1px solid var(--border-strong); border-radius: 6px; }
    .step.failed { border-color: var(--red); }
    .step.lit { border-color: var(--lime); }
    .step-row { display: flex; align-items: center; gap: 2px; }
    .step button { background: none; border: 0; color: var(--text-dim); cursor: pointer; }
    .step .name { flex: 1; padding: 3px 4px; text-align: left; font: 500 var(--fs-sm2)/1.3 var(--sans); color: var(--text); }
    .step.lit .name, .plus.lit { color: var(--lime); }
    .tiny { padding: 2px 5px; font-size: var(--fs-md); }
    .tiny:hover:not(:disabled) { color: var(--text); }
    .tiny:disabled { opacity: .3; cursor: default; }
    .plus { min-width: 34px; min-height: 32px; font-size: var(--fs-2xl); color: var(--text-dim); border-style: dashed; cursor: pointer; }
    .param { display: flex; align-items: center; gap: 6px; padding: 2px 4px; font-size: var(--fs-xs); color: var(--text-dim); white-space: nowrap; }
    .param .input { min-width: 80px; min-height: 24px; padding: 2px 6px; font: var(--fs-sm)/1.3 var(--mono); }
    .hint { padding: 0 4px; font-size: var(--fs-2xs); color: var(--text-mute); }
    .problem { color: var(--red); font-size: var(--fs-sm); overflow-wrap: anywhere; }
    .filter { width: 260px; }
    .group { display: grid; grid-template-columns: 112px 1fr; gap: 8px; padding: 5px 0; border-top: 1px solid var(--border); }
    .group h2 { padding-top: 3px; font-size: var(--fs-sm); font-weight: 500; color: var(--text-mute); }
    .group h2::first-letter { text-transform: uppercase; }
    .names { display: flex; flex-wrap: wrap; gap: 3px; }
    .names button { padding: 2px 6px; font: var(--fs-xs)/1.4 var(--sans); color: var(--text); background: var(--surface-2); border: 1px solid var(--border); border-radius: 4px; cursor: pointer; user-select: none; }
    .names button:hover { border-color: var(--lime); }
    .names .has-param::after { content: ' •'; color: var(--lime); }
    .names .faint { opacity: .4; }
    .names .current { opacity: 1; background: var(--lime); color: var(--on-lime); }
    .names .current::after { color: inherit; }
    @media (max-width: 760px) { .texts { grid-template-columns: 1fr; } }
  `],
})
export class TransformPage implements OnInit {
  readonly engine = inject(DashEngine);
  readonly store = inject(ToolTextStore);
  readonly chain = new TransformChain(remembered<ChainStep[]>('transform.chain', []));
  private readonly filterBox = viewChild.required<ElementRef<HTMLInputElement>>('filterBox');

  readonly query = signal('');
  readonly output = signal('');
  readonly failure = signal<ChainRun['error']>(null);
  /** Ids that would change the text; null when not worked out, and then nothing is faint. */
  private readonly available = signal<ReadonlySet<string> | null>(null);

  readonly ready = computed(() => this.engine.transforms().length > 0);
  readonly byId = computed(() => new Map(this.engine.transforms().map(transform => [transform.id, transform])));
  readonly litId = computed(() => this.chain.steps()[this.chain.lit()]?.id);
  readonly board = computed(() => {
    const words = this.query().trim();
    const all = this.engine.transforms();
    const found = words ? this.engine.search(words) : null;
    return this.engine.groups()
      .map(name => ({ name, transforms: all.filter(transform => transform.group === name && (!found || found.has(transform.id))) }))
      .filter(group => group.transforms.length);
  });

  constructor() {
    effect(onCleanup => {
      const steps = this.chain.steps(), text = this.store.transform();
      if (!this.ready()) return;
      const timer = setTimeout(() => {
        const run = this.engine.run(steps, text);
        this.output.set(run.output);
        this.failure.set(run.error ?? null);
      }, RUN_DELAY_MS);
      onCleanup(() => clearTimeout(timer));
    });
    effect(onCleanup => {
      const text = this.store.transform();
      if (!this.ready()) return;
      const timer = setTimeout(() => {
        const worthTrying = text.length > 0 && text.length <= AVAILABLE_MAX_LENGTH;
        try { this.available.set(worthTrying ? this.engine.available(text) : null); }
        catch { this.available.set(null); /* only the fainting is lost; every name still works */ }
      }, AVAILABLE_DELAY_MS);
      onCleanup(() => clearTimeout(timer));
    });
  }

  ngOnInit() { void this.start(); }

  async start() {
    await this.engine.load();
    if (this.ready()) this.chain.keepKnown(new Set(this.byId().keys()));
  }

  isFaint(id: string): boolean { const available = this.available(); return !!available && !available.has(id); }

  shortcut(event: KeyboardEvent) {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
    const key = event.key.toLowerCase();
    if (key === 'k') { event.preventDefault(); this.chain.lightAdd(); }
    else if (key === 'l') { event.preventDefault(); this.filterBox().nativeElement.focus(); this.filterBox().nativeElement.select(); }
  }
}
