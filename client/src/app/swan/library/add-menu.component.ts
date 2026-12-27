/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The menu "+" of the Library: a new item of each kind, one from the form in the Arena, and files from this computer.
 * SRP/DRY check: Pass - AddMenu in LibraryView.swift and keepForm in LibraryModel.swift. Files are library-adding.store.ts.
 */
import { Component, computed, inject } from '@angular/core';
import type { MenuEntry } from '../contracts';
import { fieldId, fieldNames, scenarioCode } from '../core/surfaces';
import { SWAN_ARENA } from '../desk/tokens';
import { SHELF_EMOJI } from '../kit/emoji';
import { IconComponent } from '../kit/icon.component';
import { MenuComponent } from '../kit/menu.component';
import { newModelNote, newPrompt, newSite, newSource, newTechnique } from './items';
import { LibraryAdding } from './library-adding.store';
import { LibraryStore } from './library.store';

@Component({
  selector: 'swan-library-add',
  imports: [IconComponent, MenuComponent],
  template: `<swan-menu label="New" help="Add something to the library" [entries]="entries()" (picked)="add($event)"><swan-icon name="plus" [size]="12" /></swan-menu>`,
  styles: `:host { display: inline-flex; flex: none; }`,
})
export class AddMenuComponent {
  private readonly store = inject(LibraryStore);
  private readonly adding = inject(LibraryAdding);
  private readonly arena = inject(SWAN_ARENA);

  private readonly hasForm = computed(() => {
    const tab = this.arena.front();
    return tab.form()?.fields.some(field => tab.textOf(fieldId(field))) === true;
  });
  protected readonly entries = computed<MenuEntry[]>(() => {
    const { prompt, technique, source, model, site } = SHELF_EMOJI;
    return [
      { kind: 'item', id: 'prompt', label: `${prompt} Prompt` },
      { kind: 'item', id: 'form', label: `${prompt} Prompt from the Arena’s Form`, disabled: !this.hasForm() },
      { kind: 'item', id: 'technique', label: `${technique} Technique` }, { kind: 'divider' },
      { kind: 'item', id: 'source', label: `${source} PDF or Text File…` }, { kind: 'item', id: 'link', label: `${source} Link` }, { kind: 'divider' },
      { kind: 'item', id: 'model', label: `${model} Note on a Model` }, { kind: 'divider' },
      { kind: 'item', id: 'site', label: `${site} Site` }, { kind: 'item', id: 'siteFile', label: `${site} Site from a File or Zip…` },
      { kind: 'item', id: 'siteFolder', label: `${site} Site from a Folder…` },
    ];
  });

  protected add(id: string): void {
    switch (id) {
      case 'prompt': return this.store.add({ kind: 'prompt', item: newPrompt() });
      case 'form': return this.keepForm();
      case 'technique': return this.store.add({ kind: 'technique', item: newTechnique() });
      case 'source': return void this.adding.choose('source');
      case 'link': return this.store.add({ kind: 'source', item: newSource() });
      case 'model': return this.addNote();
      case 'site': return this.store.add({ kind: 'site', item: newSite() });
      case 'siteFile': return void this.adding.choose('site');
      case 'siteFolder': return void this.adding.choose('siteFolder');
    }
  }

  /** The whole form as it is in the app now, with what is not on the page yet. */
  private keepForm(): void {
    const tab = this.arena.front(), form = tab.form(), scenario = tab.challenge()?.scenarios.find(one => one.id === form?.scenario);
    if (!form || !scenario) return;
    const checks = new Set(form.fields.filter(field => field.kind === 'check').map(fieldId));
    const texts = fieldNames(form, scenario).map(({ box, name }) => ({ box, name, text: tab.textOf(box) }))
      .filter(({ box, text }) => text && (!checks.has(box) || text === 'true')).map(({ name, text }) => ({ name, text }));
    this.store.keepTexts(scenario.name, texts);
  }

  /** About what is open on the page, as far as that is known. With a batch of models it is none of them. */
  private addNote(): void {
    const tab = this.arena.front(), scenario = tab.scenario(), models = tab.models();
    this.store.add({ kind: 'model', item: newModelNote({
      challenge: tab.challenge()?.slug ?? '', scenario: scenario ? scenarioCode(scenario) : '', model: models.length === 1 ? models[0] : '',
    }) });
  }
}
