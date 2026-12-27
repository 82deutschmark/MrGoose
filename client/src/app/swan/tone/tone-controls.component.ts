/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The middle of the Tone screen: the ready-made people, one slider for each habit, the language and the roll. The tones you
 *          saved, Save and Undo are in its header.
 * SRP/DRY check: Pass - ToneControls in ToneView.swift, looks only; state is tone.store.ts, the habits are tools/tone.ts.
 */
import { Component, computed, inject, signal } from '@angular/core';
import { HABITS, LANGUAGES, PEOPLE } from '../../tools/tone';
import { savedEntries, savedPick } from '../board/saved-names';
import { undoEntries } from '../board/screen-undo';
import { screenRow } from '../desk/screens';
import { ButtonDirective } from '../kit/button.directive';
import { EMOJI, HABIT_EMOJI, personEmoji } from '../kit/emoji';
import { IconComponent } from '../kit/icon.component';
import { KeyDirective } from '../kit/key.directive';
import { MenuComponent } from '../kit/menu.component';
import { NameLabelComponent } from '../kit/name-label.component';
import { PaneHeaderComponent } from '../kit/pane-header.component';
import { PopoverComponent } from '../kit/popover.component';
import { SaveNameComponent } from '../kit/save-name.component';
import { StrengthSliderComponent } from './strength-slider.component';
import { ToneStore } from './tone.store';

/** Where Swan's words differ from those the standard layout shows. */
const ABOUT: Partial<Record<string, string>> = { pauses: '“um”, trailing dots, a dash where the thought breaks, a sentence begun again' };
const [FOUND, ...LISTED] = LANGUAGES;

@Component({
  selector: 'swan-tone-controls',
  imports: [ButtonDirective, IconComponent, KeyDirective, MenuComponent, NameLabelComponent, PaneHeaderComponent, PopoverComponent, SaveNameComponent, StrengthSliderComponent],
  template: `
    <swan-pane-header [emoji]="emoji" [title]="store.person()?.name ?? 'Tone'" [detail]="store.isChanged() ? 'changed' : ''">
      <swan-menu class="plain" label="Undo and Redo" help="Undo and Redo" [entries]="undo()" (picked)="$event === 'undo' ? store.undo() : store.redo()"><swan-icon name="undo" [size]="12" /></swan-menu>
      @if (store.saved().length) { <swan-menu help="Use a tone you saved" [entries]="tones()" (picked)="pickSaved($event)">Tones</swan-menu> }
      <span #save><button swanButton type="button" aria-haspopup="dialog" title="Keep these sliders under a name" [disabled]="store.isSilent()" (click)="isSaving.set(!isSaving())">Save…</button></span>
      <swan-popover [open]="isSaving()" [anchor]="save" [width]="400" (openChange)="isSaving.set($event)">
        @if (isSaving()) { <swan-save-name label="Name" [name]="store.suggestedName()" [taken]="taken()" (saved)="keep($event)" (cancelled)="isSaving.set(false)" /> }
      </swan-popover>
    </swan-pane-header>
    <div class="middle">
      <div class="people">
        @for (person of people; track person.name) {
          <button swanKey type="button" [isOn]="store.isPicked(person)" [attr.aria-pressed]="store.isPicked(person)" (click)="store.pick(person)"><swan-name-label [emoji]="personEmoji(person.name)" [text]="person.name" /></button>
        }
      </div>
      @for (habit of habits; track habit.id) {
        <swan-strength-slider [emoji]="habit.emoji" [name]="habit.name" [about]="habit.about" [strength]="store.strengthOf(habit.id)" (strengthChange)="store.setStrength(habit.id, $event)"
          (pickedUp)="store.startDrag()" (letGo)="store.endDrag('Change ' + habit.name)" />
        @if (habit.id === 'emojis') {
          <swan-strength-slider class="inner" [emoji]="fancy" name="How fancy" about="How many are built ones: singers, dancers, mixed skin tones, canes" [strength]="store.tone().fancy" [disabled]="!store.strengthOf('emojis')"
            (strengthChange)="store.setFancy($event)" (pickedUp)="store.startDrag()" (letGo)="store.endDrag('Change Fancy Emojis')" />
        }
      }
    </div>
    <div class="foot">
      <label title="Whose filler, pauses, pet words and short forms are used. Found sentence by sentence, unless you pick one."><swan-name-label [emoji]="globe" text="Language" />
        <select #language (change)="store.setLanguage(language.value)">
          <option [value]="found" [selected]="store.tone().language === found">Found from the text</option>
          <hr />
          @for (one of languages; track one.value) { <option [value]="one.value" [selected]="store.tone().language === one.value">{{ one.label }}</option> }
        </select></label>
      <div class="roll">
        <button swanButton type="button" title="Another version by the same person" (click)="store.rollAgain()"><swan-icon name="die" [size]="12" />Roll Again</button>
        <input #roll type="text" inputmode="numeric" autocomplete="off" aria-label="Roll" title="The same text, sliders and number always give the same result" [value]="store.tone().roll" (change)="setRoll(roll)" />
        <button swanButton class="clear" type="button" title="Every slider at none. Your message stays." [disabled]="store.isSilent()" (click)="store.clear()">Clear</button>
      </div>
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow: hidden; border: 1px solid var(--swan-line); border-radius: 6px; background: var(--swan-panel); }
    .middle { display: flex; flex: 1 1 0; flex-direction: column; gap: 10px; min-height: 0; padding: 8px; overflow: hidden auto; border: solid var(--swan-line); border-width: 1px 0; }
    .middle > * { flex: none; }
    .people { display: flex; flex-direction: column; gap: 4px; padding-bottom: 10px; border-bottom: 1px solid var(--swan-line); }
    .inner { padding-left: 22px; }
    .foot { display: flex; flex-direction: column; gap: 6px; padding: 8px; }
    .foot label, .roll { display: flex; align-items: center; gap: 6px; }
    select { flex: 1; }
    .roll input { width: 64px; font-variant-numeric: tabular-nums; }
    .clear { margin-left: auto; }
  `,
})
export class ToneControlsComponent {
  protected readonly store = inject(ToneStore);
  protected readonly isSaving = signal(false);
  protected readonly emoji = screenRow('tone').emoji;
  protected readonly fancy = EMOJI.fancy;
  protected readonly globe = EMOJI.language;
  protected readonly personEmoji = personEmoji;
  protected readonly people = PEOPLE;
  protected readonly habits = HABITS.map(habit => ({ ...habit, about: ABOUT[habit.id] ?? habit.about, emoji: HABIT_EMOJI[habit.id] }));
  protected readonly found = FOUND.value;
  protected readonly languages = LISTED;
  protected readonly undo = computed(() => undoEntries(this.store));
  protected readonly tones = computed(() => savedEntries(this.store.saved()));
  protected readonly taken = computed(() => this.store.saved().map(person => person.name));

  /** What is not a number changes nothing, and the box shows again what counts. */
  protected setRoll(box: HTMLInputElement): void {
    const typed = box.value.trim();
    if (/^-?\d+$/.test(typed)) this.store.setRoll(Number(typed));
    box.value = String(this.store.tone().roll);
  }

  protected pickSaved(id: string): void {
    const picked = savedPick(this.store.saved(), id);
    if (picked?.forgets) this.store.forget(picked.item);
    else if (picked) this.store.pick(picked.item);
  }

  protected keep(name: string): void {
    this.store.save(name);
    this.isSaving.set(false);
  }
}
