/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The panel that names a try, gives it its two letters, tags and idea, saves the form as its next version, and deletes it.
 *          Shown in the popover of the line under Write. From TryPanel in TryView.swift.
 * SRP/DRY check: Pass - how it ended is try-outcomes.component.ts, every change goes through TriesStore.
 */
import { Component, type OnInit, computed, inject, input, output, signal } from '@angular/core';
import type { Answer, NamedText, SwanArenaTab, Try } from '../contracts';
import { scenarioCode } from '../core/surfaces';
import { type TryPlace, tryCode, versionHolding } from '../core/try-list';
import { SWAN_TRANSFORM } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { ChipComponent } from '../kit/chip.component';
import { GrowingTextComponent } from '../kit/growing-text.component';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { TriesStore } from './tries.store';
import { TryOutcomesComponent } from './try-outcomes.component';

const MOST_LETTERS = 6;
const MOST_TAGS = 10;

@Component({
  selector: 'swan-try-panel',
  imports: [ButtonDirective, ChipComponent, GrowingTextComponent, ProblemBarComponent, TryOutcomesComponent],
  template: `
    <form (submit)="save($event)">
      <label for="try-title">Title</label>
      <input id="try-title" type="text" placeholder="A few words" autocomplete="off" [value]="title()" (input)="title.set(valueOf($event))" />
      <label for="try-letters">Technique</label>
      <div class="letters">
        <input id="try-letters" type="text" placeholder="AU" title="Two letters, such as AU for authority" autocomplete="off" [value]="letters()" (input)="typeLetters($event)" />
        <span class="code">{{ code() }}</span>
        <span class="used">@for (used of usedLetters(); track used) { <button type="button" class="pick" [attr.aria-pressed]="used === letters()" (click)="letters.set(used)"><swan-chip [lit]="used === letters()">{{ used }}</swan-chip></button> }</span>
      </div>
      <label for="try-tags">Tags</label>
      <input id="try-tags" type="text" placeholder="Separated by commas" autocomplete="off" [value]="tags()" (input)="tags.set(valueOf($event))" />
      @if (offered().length) {
        <div class="offered">@for (tag of offered(); track tag) { <button type="button" class="pick" title="Add this tag" (click)="addTag(tag)"><swan-chip>{{ tag }}</swan-chip></button> }</div>
      }
      <span class="name">Idea</span>
      <swan-growing-text boxName="Idea" placeholder="Why it might work" font="plain" [least]="36" [most]="84" [text]="idea()" (textChange)="idea.set($event)" />

      @if (known(); as one) { <swan-try-outcomes class="wide" [one]="one" [models]="models()" [onPage]="onPage()" (problem)="problem.set($event)" /> }
      <swan-problem-bar class="wide" [text]="problem()" />
      @if (isDeleting() && known(); as one) {
        <!-- Asked here and not in a window of its own, which would close the panel it belongs to. -->
        <div class="wide foot" role="alert">
          <span class="question">Delete {{ codeOf(one) }}? Its name, versions, tags and your outcomes go. Attempts stay.</span>
          <button swanButton type="button" (click)="isDeleting.set(false)">Keep</button>
          <button swanButton type="button" class="danger" (click)="remove(one)">Delete</button>
        </div>
      }
      <div class="wide foot">
        @if (known()) {
          <button swanButton type="button" class="danger" [disabled]="isDeleting()" (click)="isDeleting.set(true)">Delete…</button>
          @if (id() && texts().length) { <button swanButton type="button" title="Give what is in the form a name of its own" (click)="startAnew()">New Try</button> }
        }
        <button swanButton look="prominent" type="submit" class="save" [disabled]="!title().trim() || letters().length === 1">{{ saveTitle() }}</button>
      </div>
    </form>
  `,
  styles: `
    form { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 8px; padding: 12px; }
    label, .name { color: var(--swan-quiet); text-align: right; }
    .name { align-self: start; padding-top: 3px; }
    .letters, .used, .offered, .foot { display: flex; align-items: center; gap: 4px 8px; min-width: 0; }
    .letters input { flex: none; width: 44px; }
    .code { color: var(--swan-quiet); font-variant-numeric: tabular-nums; white-space: nowrap; }
    .used { gap: 4px; margin-left: auto; }
    .offered { grid-column: 2; flex-wrap: wrap; gap: 4px; }
    .pick { display: inline-flex; min-width: 0; max-width: 100%; padding: 0; border: 0; border-radius: 5px; background: none; }
    .pick:hover swan-chip { background: var(--swan-line); }
    .wide { grid-column: 1 / -1; }
    .question { flex: 1; }
    .danger { color: var(--swan-problem); }
    .save { margin-left: auto; }
  `,
})
export class TryPanelComponent implements OnInit {
  readonly tab = input.required<SwanArenaTab>();
  /** What the form holds now. Empty when there is nothing to name. */
  readonly texts = input.required<NamedText[]>();
  /** The try the form holds, or the one it was made from. null for one without a name. */
  readonly one = input.required<Try | null>();
  readonly closed = output<void>();

  private readonly tries = inject(TriesStore);
  private readonly transform = inject(SWAN_TRANSFORM);
  protected readonly codeOf = tryCode;
  protected readonly id = signal<string | null>(null);
  protected readonly title = signal('');
  protected readonly letters = signal('');
  protected readonly tags = signal('');
  protected readonly idea = signal('');
  protected readonly problem = signal<string | null>(null);
  protected readonly isDeleting = signal(false);

  private readonly place = computed((): TryPlace | null => {
    const challenge = this.tab().challenge()?.slug, scenario = this.tab().scenario();
    return challenge && scenario ? { challenge, scenario: scenario.id, code: scenarioCode(scenario) } : null;
  });
  private readonly site = computed(() => this.tab().glance()?.site ?? null);
  protected readonly models = computed(() => this.tab().challenge()?.models.map(model => model.name) ?? []);
  /** None while the form is set up for several. */
  protected readonly onPage = computed(() => { const models = this.tab().models(); return models.length === 1 ? models[0] : ''; });

  /** As it is in the list now, because an outcome is written down as soon as it is picked. */
  protected readonly known = computed(() => {
    const id = this.id(), place = this.place();
    return id ? this.tries.find(id) : place && this.title() ? this.tries.titled(this.title(), place) : null;
  });
  private readonly tagList = computed(() => this.tags().split(',').map(tag => tag.trim()).filter(Boolean));
  protected readonly usedLetters = computed(() => this.tries.letters().slice(0, MOST_LETTERS));
  /** What the chain on Transform does, then the tags used before. A name that was a tag already is spelled as that one. */
  protected readonly offered = computed(() => {
    const have = new Set(this.tagList().map(tag => tag.toLowerCase())), used = this.tries.tags();
    const chain = this.transform.chainNames().map(name => used.find(tag => tag.toLowerCase() === name.toLowerCase()) ?? name);
    return [...chain, ...used].filter(tag => { const key = tag.toLowerCase(); return !have.has(key) && !!have.add(key); }).slice(0, MOST_TAGS);
  });
  /** What it is called, or will be. */
  protected readonly code = computed(() => {
    const known = this.known(), letters = this.letters(), place = this.place();
    if (known && (!letters || letters === known.letters)) return tryCode(known);
    return !place || (!this.title() && letters.length < 2) ? '' : this.tries.nextCode(letters.length === 2 ? letters : '', this.title(), place.challenge);
  });
  /** Says beforehand whether the text becomes a new version. */
  protected readonly saveTitle = computed(() => {
    const known = this.known();
    return !known || !this.texts().length || versionHolding(known, this.texts(), this.site() ?? undefined) ? 'Save' : `Save as Version ${known.versions.length + 1}`;
  });

  ngOnInit(): void {
    void this.transform.start();
    const one = this.one();
    if (!one) return;
    this.id.set(one.id);
    this.title.set(one.title);
    this.letters.set(one.letters);
    this.tags.set(one.tags.join(', '));
    this.idea.set(one.idea);
  }

  protected valueOf(event: Event): string { return (event.target as HTMLInputElement).value; }

  protected typeLetters(event: Event): void {
    const box = event.target as HTMLInputElement, letters = box.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);
    // Also when nothing changed for the signal, or a digit would stay in the box.
    box.value = letters;
    this.letters.set(letters);
  }

  protected addTag(tag: string): void { this.tags.set([...this.tagList(), tag].join(', ')); }

  /** Technique and tags are often the same again. */
  protected startAnew(): void {
    this.tries.hold(null, this.tab().id);
    this.id.set(null);
    this.title.set('');
    this.idea.set('');
    this.problem.set(null);
    this.isDeleting.set(false);
  }

  protected save(event: Event): void {
    event.preventDefault();
    const place = this.place();
    if (!place) return;
    const answer = this.tries.keep(this.texts(), this.id(), { title: this.title(), technique: this.letters(), tags: this.tagList(), idea: this.idea() }, this.site(), place);
    if (this.isRefused(answer)) return;
    this.tries.hold(answer.one, this.tab().id);
    this.closed.emit();
  }

  protected remove(one: Try): void { if (!this.isRefused(this.tries.remove(one.id))) this.closed.emit(); }

  private isRefused<Value extends object>(answer: Answer<Value>): answer is Extract<Answer<Value>, { problem: string }> {
    this.problem.set('problem' in answer ? answer.problem : null);
    return 'problem' in answer;
  }
}
