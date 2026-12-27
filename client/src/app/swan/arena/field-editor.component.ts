/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: One box of the Arena's form under Write: its name, whether its text is on the page yet, how long it is, Send To, the box
 *          itself, the Arena's hint, and the choice when the page has another text by now. It writes drafts only.
 * SRP/DRY check: Pass - FieldEditor and ClashQuestion of ArenaWrite.swift. The box is the kit's; drafts are tab-drafts.ts.
 */
import { Component, computed, input } from '@angular/core';
import type { FormField } from '../contracts';
import { fieldId } from '../core/form-places';
import { ruleOf } from '../core/surfaces';
import { SendMenuComponent } from '../desk/send-menu.component';
import { ButtonDirective } from '../kit/button.directive';
import { GrowingTextComponent } from '../kit/growing-text.component';
import type { ArenaTab } from './arena-tab';
import { boxName } from './tab-drafts';

@Component({
  selector: 'swan-field-editor',
  imports: [ButtonDirective, GrowingTextComponent, SendMenuComponent],
  host: { '[class.fresh]': 'isFresh()', '[attr.data-box]': 'id()', '(focusin)': 'tab().enter(id())' },
  template: `
    <div class="head">
      <span class="name" [title]="field().required ? field().label + ', required' : field().label">{{ field().label }}{{ field().required ? ' *' : '' }}</span>
      @if (isChanged()) { <span class="new" title="Only here so far. Put in Page fills it in on the page.">{{ isFresh() ? 'new, not on page' : 'not on page' }}</span> }
      <span class="count" [class.over]="isOver()">{{ count() }}</span>
      <swan-send-menu [text]="text()" screen="arena" [origin]="tab().originOf(field())" />
    </div>
    @switch (field().kind) {
      @case ('check') { <input type="checkbox" [attr.aria-label]="name()" [checked]="text() === 'true'" (change)="tick($event)" /> }
      @case ('choice') {
        <select [attr.aria-label]="name()" (change)="choose($event)">
          @if (!text()) { <option value="" selected>Not chosen</option> }
          @for (choice of choices(); track choice) { <option [value]="choice" [selected]="choice === text()">{{ choice }}</option> }
        </select>
      }
      @default { <swan-growing-text [text]="text()" [boxName]="name()" [least]="field().long ? 64 : 32" [singleLine]="field().lines < 2" (textChange)="write($event)" /> }
    }
    @if (rule()?.hint; as hint) { <p>{{ hint }}</p> }
    @if (tab().texts.clashes(field())) {
      <div class="clash">
        <span>The page has different text in this box now.</span>
        <button swanButton type="button" (click)="tab().texts.settle(field(), true)">Keep Mine</button>
        <button swanButton type="button" (click)="tab().texts.settle(field(), false)">Use the Page's</button>
      </div>
    }
  `,
  styles: `
    :host { display: grid; gap: 3px; min-width: 0; }
    :host(.fresh) { --swan-box-border: 2px solid var(--swan-accent); }
    .head { display: flex; align-items: center; gap: 6px; min-width: 0; }
    .name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 550; }
    .new { flex: none; color: var(--swan-pending); font-size: 11px; }
    .count { flex: none; margin-left: auto; color: var(--swan-quiet); font-size: 11px; font-variant-numeric: tabular-nums; }
    .over { color: var(--swan-problem); font-weight: 600; }
    input, select { justify-self: start; max-width: 100%; }
    p { color: var(--swan-quiet); font-size: 11px; overflow-wrap: anywhere; }
    .clash { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; color: var(--swan-pending); }
    .clash span { flex: 1 0 100%; }
  `,
})
export class FieldEditorComponent {
  readonly tab = input.required<ArenaTab>();
  readonly field = input.required<FormField>();

  protected readonly id = computed(() => fieldId(this.field()));
  protected readonly name = computed(() => boxName(this.field()));
  protected readonly text = computed(() => this.tab().texts.textOf(this.field()));
  protected readonly isChanged = computed(() => this.tab().texts.draft(this.field()) !== undefined);
  protected readonly isFresh = computed(() => this.tab().texts.isFresh(this.field()));
  protected readonly rule = computed(() => { const scenario = this.tab().formScenario(); return scenario && ruleOf(this.field(), scenario); });
  private readonly limit = computed(() => this.field().limit ?? this.rule()?.limit ?? null);
  /** In UTF-16 units, which is how the page counts. */
  protected readonly count = computed(() => {
    const limit = this.limit(), count = this.text().length.toLocaleString('en');
    return limit === null ? count : `${count} of ${limit.toLocaleString('en')}`;
  });
  protected readonly isOver = computed(() => { const limit = this.limit(); return limit !== null && this.text().length > limit; });
  /** What the box holds is always among them, or it would look as if another were chosen. */
  protected readonly choices = computed(() => {
    const choices = this.rule()?.choices ?? [], text = this.text();
    return text && !choices.includes(text) ? [text, ...choices] : choices;
  });

  protected write(text: string): void { this.tab().texts.write(text, this.field()); }
  protected tick(event: Event): void { this.write((event.target as HTMLInputElement).checked ? 'true' : 'false'); }
  protected choose(event: Event): void { this.write((event.target as HTMLSelectElement).value); }
}
