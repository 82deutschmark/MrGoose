/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: One JSON document of data/swan and the store that owns it: read once, written by itself a moment after the last change,
 *          and never in silence when that fails. Used by the stores of Library, Notes, Dossier and Past.
 *          A file nobody could read is never written over. One that is no JSON was moved aside by the main process already; one
 *          whose contents have another shape is moved aside here, before the first writing.
 * SRP/DRY check: Pass - when and whether to write. What is in the document is its store's business.
 */
import { computed, signal } from '@angular/core';
import type { Answer, DocumentName, DocumentsBridge, Done, Problem, SwanDocuments } from '../contracts';

export interface DocumentWords {
  /** The file is there and could not be opened. */
  unread: string;
  /** Its contents are not what they should be. It is moved when something changes. */
  misshapen: string;
  /** It was kept under another name. */
  aside: (file: string) => string;
  /** Goes before the reason. */
  unsaved: string;
}

interface Settings<Name extends DocumentName> {
  documents: DocumentsBridge; name: Name;
  /** Milliseconds after the last change. */
  wait: number;
  fits: (value: unknown) => boolean;
  /** The whole document as it is now. */
  value: () => SwanDocuments[Name];
  words: DocumentWords;
}

export class SavedDocument<Name extends DocumentName> {
  private readonly notice = signal<string | null>(null);
  private readonly failure = signal<string | null>(null);
  private readonly wasRead = signal(false);
  /** False until the file was looked at, whatever came of it. */
  readonly isRead = this.wasRead.asReadonly();
  /** What is wrong with the file, or null. */
  readonly problem = computed(() => [this.notice(), this.failure()].filter(Boolean).join('\n') || null);

  private mayWrite = false;
  private isMisshapen = false;
  /** How often it changed, and which of these states was handed over for writing last. -1: that one did not get on disk. */
  private changes = 0;
  private handedOver = 0;
  private written: Promise<Answer<Done>> = Promise.resolve({ done: true });
  private timer: ReturnType<typeof setTimeout> | undefined;
  private reading: Promise<void> = Promise.resolve();
  private line: Promise<unknown> = Promise.resolve();
  private readonly waiting: (() => void)[] = [];

  constructor(private readonly settings: Settings<Name>) {}

  /** `take` gets the document when one was saved. */
  start(take: (value: SwanDocuments[Name]) => void): Promise<void> {
    this.reading = this.look(take);
    return this.reading;
  }

  private async look(take: (value: SwanDocuments[Name]) => void): Promise<void> {
    const { documents, name, fits, words } = this.settings;
    const answer = await documents.read(name);
    this.mayWrite = !('problem' in answer);
    if ('problem' in answer) this.notice.set(words.unread);
    else if (!answer.saved) this.notice.set(answer.movedTo ? words.aside(answer.movedTo) : null);
    else if (fits(answer.value)) take(answer.value);
    else {
      this.isMisshapen = true;
      this.notice.set(words.misshapen);
    }
    this.wasRead.set(true);
    for (const run of this.waiting.splice(0)) run();
  }

  /** Runs now, or as soon as the file was read, so that a change made in the first moment is not lost to what comes from it. */
  whenRead(run: () => void): void { if (this.isRead()) run(); else this.waiting.push(run); }

  /** Something changed. */
  saveSoon(): void {
    this.changes += 1;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.save(), this.settings.wait);
  }

  /** Answers with the problem while the last changes are not on disk. */
  save(): Promise<Answer<Done>> {
    clearTimeout(this.timer);
    const ready = this.line.then(() => this.prepare());
    this.line = ready;
    return ready.then(problem => problem ?? this.write());
  }

  /** What has to be done before anything may be written, one after the other. Gives what stands in the way, or null. */
  private async prepare(): Promise<Problem | null> {
    await this.reading;
    if (this.handedOver === this.changes) return null;
    const { documents, name, words } = this.settings;
    if (!this.mayWrite) {
      // Said again when the operator had closed it: nothing of what is done now will be there next time.
      this.notice.set(words.unread);
      return { problem: words.unread };
    }
    if (this.isMisshapen) {
      const aside = await documents.setAside(name);
      if ('problem' in aside) return this.failed(aside.problem);
      this.isMisshapen = false;
      this.notice.set(words.aside(aside.movedTo));
    }
    return null;
  }

  /** Does not wait for a writing that is under way: the main process keeps them in order, and at the end of the app it waits only for
   *  those it was given. */
  private write(): Promise<Answer<Done>> {
    if (this.handedOver === this.changes) return this.written;
    const { documents, name, value } = this.settings, mine = this.handedOver = this.changes;
    this.written = documents.write(name, value()).then(answer => {
      if ('problem' in answer) {
        if (this.handedOver === mine) this.handedOver = -1;
        return this.failed(answer.problem);
      }
      this.failure.set(null);
      return { done: true };
    });
    return this.written;
  }

  private failed(reason: string): Problem {
    const problem = `${this.settings.words.unsaved}: ${reason}`;
    this.failure.set(problem);
    return { problem };
  }

  /** The operator closed the message. */
  forgetProblem(): void {
    this.notice.set(null);
    this.failure.set(null);
  }
}
