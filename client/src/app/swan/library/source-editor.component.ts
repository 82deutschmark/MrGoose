/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The editor of a source: title, link, tags and notes, and the text of its file, which can be copied or sent on. A link is only
 *          opened by its button, in the operator's own browser, and only when it is a web address.
 * SRP/DRY check: Pass - SourceEditor in LibraryEditors.swift. The text comes from the backend through library-shelf.store.ts.
 */
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import type { Answer, Done, LibrarySource } from '../contracts';
import { SendMenuComponent } from '../desk/send-menu.component';
import { SWAN_BRIDGE } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { copyText } from '../kit/copy';
import { ExactTextComponent } from '../kit/exact-text.component';
import { TextPaneComponent } from '../kit/text-pane.component';
import { LibraryBarComponent, LongFieldComponent, ShortFieldComponent, TagFieldComponent } from './editor-parts.component';
import { LibraryShelf } from './library-shelf.store';
import { LibraryStore } from './library.store';

@Component({
  selector: 'swan-source-editor',
  imports: [ButtonDirective, ExactTextComponent, LibraryBarComponent, LongFieldComponent, SendMenuComponent, ShortFieldComponent, TagFieldComponent, TextPaneComponent],
  template: `
    <swan-library-bar [item]="{ kind: 'source', item: source() }">
      @if (address(); as url) { <button swanButton type="button" (click)="open(files.openLink(url))">Open Link</button> }
      @if (source().file; as file) { <button swanButton type="button" (click)="open(files.openSource(file))">Open File</button> }
      <swan-send-menu title="Sends the whole text" [text]="text()" screen="library" [origin]="null" />
    </swan-library-bar>
    <div class="fields">
      <swan-short-field name="Title" hint="Title" [text]="source().title" (textChange)="change({ title: $event })" />
      <swan-short-field name="Link" hint="https://" [text]="source().link" (textChange)="change({ link: $event })" />
      <swan-tag-field [tags]="source().tags" (tagsChange)="change({ tags: $event })" />
    </div>
    @if (source().file) {
      <swan-long-field class="notes" name="Notes" [most]="90" [text]="source().notes" (textChange)="change({ notes: $event })" />
      <swan-text-pane title="Text of the file" [counted]="text()">
        <ng-container header><span class="quiet">{{ state() }}</span><button swanButton type="button" [disabled]="!text()" (click)="copy(text())">Copy</button></ng-container>
        <swan-exact-text boxName="Text of the file" font="plain" [editable]="false" [text]="text()" />
      </swan-text-pane>
    } @else {
      <div class="page"><swan-long-field name="Notes" hint="What it says. Swan Singer does not open the link by itself." [text]="source().notes" (textChange)="change({ notes: $event })" /></div>
    }
  `,
  styleUrl: './editor.css',
  styles: `
    .fields { flex: none; padding: 8px; }
    .notes { flex: none; padding: 0 8px 8px; }
    swan-text-pane { flex: 1 1 0; margin: 0 8px 8px; }
    .quiet { color: var(--swan-quiet); }
  `,
})
export class SourceEditorComponent {
  readonly source = input.required<LibrarySource>();
  private readonly store = inject(LibraryStore);
  private readonly shelf = inject(LibraryShelf);
  protected readonly files = inject(SWAN_BRIDGE).files;
  protected readonly copy = copyText;
  protected readonly text = signal('');
  protected readonly state = signal('');
  private readonly file = computed(() => this.source().file ?? null);
  private readonly pages = computed(() => this.source().pages);

  /** Only a web address, whoever wrote the link. */
  protected readonly address = computed(() => {
    const link = this.source().link.trim();
    if (!URL.canParse(link)) return null;
    const { protocol, host } = new URL(link);
    return ['http:', 'https:'].includes(protocol) && host ? link : null;
  });

  constructor() {
    effect(onCleanup => {
      const file = this.file(), pages = this.pages();
      let isWanted = true;
      onCleanup(() => { isWanted = false; });
      this.text.set('');
      if (!file) return;
      this.state.set('Reading');
      void this.shelf.textOf(file).then(answer => {
        if (!isWanted) return;
        const text = 'problem' in answer ? '' : answer.text;
        this.text.set(text);
        // In the backend's own words, so a file that is gone and one that cannot be read are told apart.
        this.state.set('problem' in answer ? answer.problem : !text ? 'No text in it, only pictures of pages' : pages === undefined ? '' : `${pages} ${pages === 1 ? 'page' : 'pages'}`);
      });
    });
  }

  protected async open(asked: Promise<Answer<Done>>): Promise<void> {
    const answer = await asked;
    this.store.say('problem' in answer ? answer.problem : null);
  }

  /** The list has the newest on top, so the date stays; a source must not jump while its title is typed. */
  protected change(values: Partial<LibrarySource>): void {
    const one = this.store.item(this.source().id);
    if (one?.kind === 'source') this.store.edit({ kind: 'source', item: { ...one.item, ...values } });
  }
}
