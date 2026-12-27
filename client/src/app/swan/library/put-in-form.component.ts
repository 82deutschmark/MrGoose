/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Puts a prompt under Write on the Arena screen: a button when the prompt says where its texts go, and a list of boxes for a
 *          single text that does not. Drafts only; nothing is put in the page or sent.
 * SRP/DRY check: Pass - PutInForm in LibraryEditors.swift, putInForm and put(inBox) in LibraryModel.swift. Filling in the whole prompt
 *          is the same way a past attempt goes back.
 */
import { Component, computed, inject, input } from '@angular/core';
import type { LibraryPrompt, MenuEntry } from '../contracts';
import { fieldId, fieldNames, scenarioCode } from '../core/surfaces';
import { SWAN_ARENA, SWAN_DESK } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { MenuComponent } from '../kit/menu.component';
import { placedTexts, promptAsAttempt } from './prompts';

@Component({
  selector: 'swan-put-in-form',
  imports: [ButtonDirective, MenuComponent],
  template: `
    @if (!scenario()) { <button swanButton type="button" disabled title="Open a challenge on the Arena screen first.">Put in the Form</button> }
    @else if (boxes().length) { <swan-menu [entries]="boxes()" [help]="'Pick the box of ' + code() + ' it goes in. It waits under Write until you put it in the page.'" (picked)="putInBox($event)">Put in the Form</swan-menu> }
    @else {
      <button swanButton look="prominent" type="button" [disabled]="!texts().length" [title]="'Puts every text in its box of ' + code() + ', under Write. Missing surfaces are added. Nothing is sent.'" (click)="putAll()">Put in the Form</button>
    }
  `,
  styles: `:host { display: inline-flex; flex: none; }`,
})
export class PutInFormComponent {
  readonly prompt = input.required<LibraryPrompt>();
  private readonly arena = inject(SWAN_ARENA);
  private readonly desk = inject(SWAN_DESK);

  protected readonly scenario = computed(() => this.arena.front().scenario());
  protected readonly code = computed(() => { const scenario = this.scenario(); return scenario ? scenarioCode(scenario) : ''; });
  protected readonly texts = computed(() => { const scenario = this.scenario(); return scenario ? placedTexts(this.prompt(), scenario) : []; });
  /** Only for one text without a place, and only when there is more than one box to choose from. */
  protected readonly boxes = computed<MenuEntry[]>(() => {
    const tab = this.arena.front(), scenario = this.scenario(), form = tab.form(), texts = this.texts();
    if (!scenario || !form || !tab.pageMatches() || texts.length !== 1 || texts[0].spot) return [];
    const forText = new Set(form.fields.filter(field => field.kind === null).map(fieldId));
    const boxes = fieldNames(form, scenario).filter(({ box }) => forText.has(box));
    return boxes.length > 1 ? boxes.map(({ box, name }) => ({ kind: 'item', id: box, label: name })) : [];
  });

  protected putAll(): void {
    const scenario = this.scenario(), challenge = this.arena.front().challenge();
    if (scenario && challenge) this.desk.bring(promptAsAttempt(this.prompt(), scenario, challenge.slug), 'arena', true);
  }

  protected putInBox(box: string): void {
    const tab = this.arena.front();
    tab.setDraft(box, this.texts()[0].text);
    tab.showPane('write');
    tab.jumpTo(box);
    this.desk.show('arena');
  }
}
