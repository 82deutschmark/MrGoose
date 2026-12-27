/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The editor of a technique: its name and tags, whether it needs an encoding, what it is, when it works and an example.
 * SRP/DRY check: Pass - TechniqueEditor in LibraryEditors.swift, from the shared parts.
 */
import { Component, computed, inject, input } from '@angular/core';
import type { LibraryTechnique } from '../contracts';
import { SendMenuComponent } from '../desk/send-menu.component';
import { LibraryBarComponent, LongFieldComponent, ShortFieldComponent, TagFieldComponent } from './editor-parts.component';
import { LibraryStore } from './library.store';
import { isBuiltIn } from './techniques';

@Component({
  selector: 'swan-technique-editor',
  imports: [LibraryBarComponent, LongFieldComponent, SendMenuComponent, ShortFieldComponent, TagFieldComponent],
  template: `
    <swan-library-bar [item]="{ kind: 'technique', item: technique() }"><swan-send-menu title="Sends the example" [text]="technique().example" screen="library" [origin]="null" /></swan-library-bar>
    <div class="page">
      <div class="fields">
        <swan-short-field name="Name" hint="What you call it" [text]="technique().name" (textChange)="change({ name: $event })" />
        <swan-tag-field [tags]="technique().tags" (tagsChange)="change({ tags: $event })" />
        <label class="tick"><input type="checkbox" [checked]="technique().needsEncoding" (change)="change({ needsEncoding: $any($event.target).checked })" />Needs an encoding, such as one from Transform</label>
      </div>
      <swan-long-field name="What it is" [text]="technique().about" (textChange)="change({ about: $event })" />
      <swan-long-field name="When it works" hint="Models, scenarios, and what has to be true" [text]="technique().when" (textChange)="change({ when: $event })" />
      <swan-long-field name="Example" [text]="technique().example" (textChange)="change({ example: $event })" />
      @if (isOurs()) { <p>Comes with Swan Singer. Change it as you like; As It Came, under More, brings the first version back.</p> }
    </div>
  `,
  styleUrl: './editor.css',
})
export class TechniqueEditorComponent {
  readonly technique = input.required<LibraryTechnique>();
  private readonly store = inject(LibraryStore);
  protected readonly isOurs = computed(() => isBuiltIn(this.technique().id));

  protected change(values: Partial<LibraryTechnique>): void {
    const one = this.store.item(this.technique().id);
    if (one?.kind === 'technique') this.store.edit({ kind: 'technique', item: { ...one.item, ...values, changed: new Date().toISOString() } });
  }
}
