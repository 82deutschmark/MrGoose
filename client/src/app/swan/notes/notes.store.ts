/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The operator's notes: one text that saves itself in data/swan/notes.json. Texts from other screens and past attempts are added
 *          at the end, and what was brought in last can go back to the Arena without the rest.
 * SRP/DRY check: Pass - NotesModel in NotesView.swift. Reading and writing the file is library/saved-document.ts.
 */
import { Injectable, Injector, computed, inject, signal } from '@angular/core';
import type { Answer, Done, PastInHand, TextScreen } from '../contracts';
import { noteOf } from '../core/past-layout';
import { SWAN_BRIDGE, SWAN_DESK } from '../desk/tokens';
import { SavedDocument } from '../library/saved-document';

@Injectable({ providedIn: 'root' })
export class NotesStore implements TextScreen {
  private readonly injector = inject(Injector);
  private readonly all = signal('');
  readonly text = this.all.asReadonly();
  /** Everything above the text that was brought in last. */
  private readonly beforeLast = signal('');

  private readonly file = new SavedDocument({
    documents: inject(SWAN_BRIDGE).documents, name: 'notes', wait: 500, value: () => ({ text: this.all() }),
    fits: value => typeof (value as { text?: unknown } | null)?.text === 'string',
    words: {
      unread: 'Your notes file could not be read, so nothing will be saved over it.', misshapen: 'Your notes file could not be read. It will be kept under another name when you write something.',
      aside: file => `Your notes file could not be read. It was kept as ${file}.`, unsaved: 'Notes were not saved',
    },
  });
  readonly problem = this.file.problem;
  readonly isRead = this.file.isRead;

  /** Notes are only ever added to, so nothing comes in unasked. */
  readonly pullsByItself = false;
  readonly currentText = null;
  readonly isUntouched = signal(false).asReadonly();

  /** What was brought in last, with the changes to it and anything written after it. "" once the notes above it have changed, because
   *  then it is no longer clear where it starts. */
  readonly lastBroughtIn = computed(() => (this.all().startsWith(this.beforeLast()) ? this.all().slice(this.beforeLast().length) : ''));
  /** Where that starts, so that opening Notes shows it instead of the top of a long text. */
  readonly lastStart = computed(() => (this.lastBroughtIn() ? this.beforeLast().length : null));

  constructor() {
    void this.file.start(saved => this.all.set(saved.text));
    // The Desk may still be being made.
    queueMicrotask(() => this.injector.get(SWAN_DESK).onSave(() => this.save()));
  }

  setText(text: string): void {
    if (text === this.all()) return;
    this.all.set(text);
    this.file.saveSoon();
  }

  takeText(text: string): void { this.add(text, ''); }

  takePast(past: PastInHand): void {
    // The line that says which attempt it is comes first, and is no part of what goes back to the Arena.
    if (past.field) this.add(past.field.text, noteOf(past.summary, ''));
  }

  private add(text: string, heading: string): void {
    this.file.whenRead(() => {
      const now = this.all(), gap = !now || now.endsWith('\n\n') ? '' : now.endsWith('\n') ? '\n' : '\n\n';
      this.beforeLast.set(now + gap + heading);
      this.setText(this.beforeLast() + text);
    });
  }

  save(): Promise<Answer<Done>> { return this.file.save(); }
}
