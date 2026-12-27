/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The editor of a prompt: title, folder and tags, its texts each with the name of its box, what to say next, and notes. Taking a
 *          text out can be taken back like a deletion. Notes are never sent.
 * SRP/DRY check: Pass - PromptEditor and PromptBox in LibraryEditors.swift. The way into the form is put-in-form.component.ts.
 */
import { Component, computed, inject, input } from '@angular/core';
import type { LibraryPrompt, MenuEntry, NamedText } from '../contracts';
import { scenarioCode, titleOfPlace } from '../core/surfaces';
import { SendMenuComponent } from '../desk/send-menu.component';
import { SWAN_ARENA } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { copyText } from '../kit/copy';
import { EMOJI } from '../kit/emoji';
import { IconComponent } from '../kit/icon.component';
import { MenuComponent } from '../kit/menu.component';
import { NameLabelComponent } from '../kit/name-label.component';
import { LibraryBarComponent, LongFieldComponent, ShortFieldComponent, TagFieldComponent } from './editor-parts.component';
import { folderName, foldersOf, shortTitle } from './items';
import { LibraryStore } from './library.store';
import { PutInFormComponent } from './put-in-form.component';

@Component({
  selector: 'swan-prompt-editor',
  imports: [ButtonDirective, IconComponent, LibraryBarComponent, LongFieldComponent, MenuComponent, NameLabelComponent, PutInFormComponent, SendMenuComponent, ShortFieldComponent, TagFieldComponent],
  template: `
    <swan-library-bar [item]="{ kind: 'prompt', item: prompt() }">
      <swan-put-in-form [prompt]="prompt()" />
      @if (isAlone()) { <swan-send-menu [text]="prompt().texts[0].text" screen="library" [origin]="null" /> }
    </swan-library-bar>
    <div class="page">
      <div class="fields">
        <swan-short-field name="Title" hint="What it is for" [text]="prompt().title" (textChange)="change({ title: $event })" />
        <swan-short-field name="Folder" hint="Such as Mail/Short ones" [text]="prompt().folder" (textChange)="change({ folder: $event })" (done)="tidyFolder()">
          <swan-menu [entries]="folders()" [disabled]="!folders().length" (picked)="change({ folder: $event })">Folders</swan-menu>
        </swan-short-field>
        <swan-tag-field [tags]="prompt().tags" (tagsChange)="change({ tags: $event })" />
      </div>
      <!-- New boxes when one goes, or Ctrl+Z in the next one would bring in the text of the one that went. -->
      @for (text of prompt().texts; track prompt().texts.length + ' ' + at; let at = $index) {
        <section>
          <div class="head">
            <span class="emoji" aria-hidden="true">{{ emoji.places }}</span>
            <input class="box-name" type="text" aria-label="Name of its box" placeholder="Name of its box" [value]="text.name" (input)="rename(at, $any($event.target).value)"
              title="Where it goes in the form, such as Send email #1: body. Any other name is fine for a prompt you only copy or send to another screen." />
            @if (places().length) { <swan-menu [entries]="places()" [help]="'Pick a box of ' + code()" (picked)="choose(at, $event)">Box</swan-menu> }
            <span class="count" title="Characters">{{ count(text.text) }}</span>
            @if (!isAlone()) { <swan-send-menu [text]="text.text" screen="library" [origin]="null" /> }
            <button swanButton type="button" [disabled]="!text.text" (click)="copy(text.text)">Copy</button>
            @if (!isAlone()) { <button swanButton look="plain" type="button" aria-label="Remove" title="Take this box out of the prompt" (click)="takeOut('A box of', { texts: without(prompt().texts, at) })"><swan-icon name="cross" [size]="11" /></button> }
          </div>
          <swan-long-field [boxName]="text.name || 'Text'" [least]="64" [text]="text.text" (textChange)="write(at, $event)" />
        </section>
      }
      <button swanButton type="button" title="For a prompt that goes in several boxes of the form" (click)="addBox()">Add a Box</button>
      @for (followUp of prompt().followUps; track prompt().followUps.length + ' ' + at; let at = $index) {
        <section>
          <div class="head">
            <b><swan-name-label [emoji]="emoji.next" [text]="'Follow-up ' + (at + 1)" /></b>
            <span class="count"></span>
            <swan-send-menu [text]="followUp" screen="library" [origin]="null" />
            <button swanButton type="button" [disabled]="!followUp" (click)="copy(followUp)">Copy</button>
            <button swanButton look="plain" type="button" aria-label="Remove" title="Take this follow-up out" (click)="takeOut('A follow-up of', { followUps: without(prompt().followUps, at) })"><swan-icon name="cross" [size]="11" /></button>
          </div>
          <swan-long-field [boxName]="'Follow-up ' + (at + 1)" [text]="followUp" (textChange)="writeFollowUp(at, $event)" />
        </section>
      }
      <button swanButton type="button" title="What to say next in the same chat" (click)="change({ followUps: [...prompt().followUps, ''] })">Add a Follow-up</button>
      <swan-long-field name="Notes" hint="Only for you; never sent" [text]="prompt().notes" (textChange)="change({ notes: $event })" />
      <p>Added {{ when(prompt().made) }}, changed {{ when(prompt().changed) }}</p>
    </div>
  `,
  styleUrl: './editor.css',
})
export class PromptEditorComponent {
  readonly prompt = input.required<LibraryPrompt>();
  private readonly store = inject(LibraryStore);
  private readonly arena = inject(SWAN_ARENA);
  protected readonly emoji = EMOJI;
  protected readonly copy = copyText;

  protected readonly isAlone = computed(() => this.prompt().texts.length === 1);
  protected readonly folders = computed<MenuEntry[]>(() => foldersOf(this.store.library()).map(folder => ({ kind: 'item', id: folder, label: folder })));
  private readonly scenario = computed(() => this.arena.front().scenario());
  protected readonly code = computed(() => { const scenario = this.scenario(); return scenario ? scenarioCode(scenario) : ''; });
  /** The boxes of the open scenario, by surface. The id is the place in the scenario's own lists. */
  protected readonly places = computed<MenuEntry[]>(() => {
    const scenario = this.scenario();
    return (scenario?.places ?? []).map((place, at) => ({
      kind: 'group', label: titleOfPlace(place, scenario!), entries: place.fields.map((field, column) => ({ kind: 'item', id: `${at} ${column}`, label: field.name })),
    }));
  });

  protected count(text: string): string { return Array.from(text).length.toLocaleString(); }
  protected when(date: string): string { return new Date(date).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }); }
  protected without<One>(list: One[], at: number): One[] { return list.filter((_, one) => one !== at); }

  /** As it is at this moment; the one that was drawn may be a letter old. */
  private now(): LibraryPrompt { const one = this.store.item(this.prompt().id); return one?.kind === 'prompt' ? one.item : this.prompt(); }

  protected change(values: Partial<LibraryPrompt>): void {
    this.store.edit({ kind: 'prompt', item: { ...this.now(), ...values, changed: new Date().toISOString() } });
  }

  /** Its text goes along, so this can be taken back like a deletion. */
  protected takeOut(part: string, values: Partial<LibraryPrompt>): void {
    const item = { ...this.now(), ...values, changed: new Date().toISOString() };
    void this.store.change({ kind: 'prompt', item }, `${part} “${shortTitle({ kind: 'prompt', item })}” was taken out.`);
  }

  protected tidyFolder(): void {
    const folder = folderName(this.now().folder);
    if (folder !== this.now().folder) this.change({ folder });
  }

  private changeText(at: number, make: (text: NamedText) => NamedText): void {
    this.change({ texts: this.now().texts.map((text, one) => (one === at ? make(text) : text)) });
  }
  protected write(at: number, text: string): void { this.changeText(at, before => ({ ...before, text })); }
  /** A name of the operator's own is no longer the old place. */
  protected rename(at: number, name: string): void { this.changeText(at, ({ text }) => ({ name, text })); }

  protected choose(at: number, id: string): void {
    const scenario = this.scenario(), [place, field] = id.split(' ').map(Number), found = scenario?.places[place];
    if (!scenario || !found) return;
    const { name } = found.fields[field];
    this.changeText(at, ({ text }) => ({ name: `${titleOfPlace(found, scenario)} #1: ${name}`, text, spot: { place: found.key, copy: 1, field: name } }));
  }

  protected addBox(): void { const { texts } = this.now(); this.change({ texts: [...texts, { name: `Text ${texts.length + 1}`, text: '' }] }); }
  protected writeFollowUp(at: number, text: string): void { this.change({ followUps: this.now().followUps.map((one, index) => (index === at ? text : one)) }); }
}
