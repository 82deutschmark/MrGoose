/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Keeps what each Arena tab holds of its page's form on this computer, so that it is still there after the page or the
 *          app went away: one file for each tab in data/swan/forms, read once when the tab is made and written whole after every
 *          change. A tab asks here for its keeping, puts every new value in it, and has it forgotten when the tab is closed.
 *          A file that could not be read is never written over: it stays until there is something new to keep, and is put aside
 *          then. What could not be read or written is said in a sentence that the tab shows with a Close button.
 * SRP/DRY check: Pass - what is kept and when is core/kept-forms.ts and the tab itself; the files are electron/swan/forms.cjs. The
 *          reading and writing that ArenaModel.swift and ArenaKeep.swift (writeKept) do for one tab on the Mac. library/saved-document.ts
 *          is for a document by fixed name that waits before it writes; this is a file for each tab, written at once.
 */
import { Injectable, Injector, inject, signal } from '@angular/core';
import type { Answer, Done, FormsBridge, KeptFormsValue, Problem, SwanTabId } from '../contracts';
import { KeptForms } from '../core/kept-forms';
import { SWAN_BRIDGE, SWAN_DESK } from '../desk/tokens';

const UNREAD = 'What was kept of this tab\'s form could not be read. The file stays, and is put aside when there is something new to keep.';
const putAside = (file: string): string => `What was kept of this tab's form could not be read. It was put aside as ${file}, in the folder forms beside the app's other files.`;
const notKept = (reason: string): string => `The text in this tab's form could not be kept on this computer, so it is only on the page: ${reason}`;

/** As the file would have it, for telling whether anything changed. */
const written = (forms: KeptForms): string => JSON.stringify(forms.value);

/** All that is kept of one tab, and its file. Made by KeptFormsStore.of. */
export class TabKeeping {
  private readonly held = signal(new KeptForms());
  private readonly wasRead = signal(false);
  private readonly said = signal<string | null>(null);
  /** What is kept now. Empty until the file was read. */
  readonly forms = this.held.asReadonly();
  /** False until the file was looked at, whatever came of it. */
  readonly isRead = this.wasRead.asReadonly();
  /** Why the text could not be read or kept, as a sentence to show. */
  readonly trouble = this.said.asReadonly();
  /** Done once the file was read, with what it held. It never fails: a file that could not be read gives nothing kept, and `trouble`. */
  readonly ready: Promise<KeptForms>;

  /** The file there could not be read, so it has to be put aside before anything is written. */
  private isUnreadable = false;
  /** Why the newest value is not on disk, or null when it is. It stays when the operator closes the sentence. */
  private notOnDisk: string | null = null;
  private isClosed = false;
  /** The value that waits for the writing under way to end. Only the newest one waits. */
  private next: { value: KeptFormsValue | null } | null = null;
  private writing: Promise<void> | null = null;
  private readonly waiting: ((forms: KeptForms) => KeptForms)[] = [];

  constructor(private readonly tab: SwanTabId, private readonly files: FormsBridge) { this.ready = this.read(); }

  private async read(): Promise<KeptForms> {
    const answer = await this.files.read(this.tab);
    // When nobody answered, nobody knows whether a file is there. Counting it as unreadable keeps it from being written over.
    const found = 'problem' in answer || answer.unreadable ? null : answer.kept === null ? new KeptForms() : KeptForms.read(answer.kept);
    if (!found) {
      this.isUnreadable = true;
      this.said.set(UNREAD);
    }
    if (found && !this.isClosed) this.held.set(found);
    this.wasRead.set(true);
    for (const rule of this.waiting.splice(0)) this.change(rule);
    return this.held();
  }

  /** Keeps this from now on, and writes it down if it differs from what was kept. Use it once `ready` is done: before that, what the
   *  file holds is not known yet, and this takes its place. */
  set(next: KeptForms): void { this.change(() => next); }

  /** The value that follows from what is kept, by a rule of KeptForms such as `forms => forms.see(now)`. Before the file was read, the
   *  rule waits and is applied to what the file held. */
  change(rule: (forms: KeptForms) => KeptForms): void {
    if (this.isClosed) return;
    if (!this.wasRead()) { this.waiting.push(rule); return; }
    const before = this.held(), after = rule(before);
    if (after === before || written(after) === written(before)) return;
    this.held.set(after);
    this.write(after.value);
  }

  /** The operator closed the sentence. */
  closeTrouble(): void { this.said.set(null); }

  /** The tab is closed for good: nothing is kept of it any more, and its file goes. One that could not be read is put aside instead. */
  end(): void {
    if (this.isClosed) return;
    this.isClosed = true;
    this.waiting.length = 0;
    this.held.set(new KeptForms());
    this.said.set(null);
    void this.ready.then(() => this.write(null));
  }

  /** One writing at a time, so that a file is put aside once and not the new one after it. What changes meanwhile waits, the newest only. */
  private write(value: KeptFormsValue | null): void {
    this.next = { value };
    if (!this.writing) this.writing = this.writeOn();
  }

  private async writeOn(): Promise<void> {
    try {
      for (let one = this.next; one; one = this.next) {
        this.next = null;
        const answer = await this.files.write(this.tab, one.value, this.isUnreadable);
        if ('problem' in answer) {
          this.notOnDisk = notKept(answer.problem);
          if (!this.isClosed) this.said.set(this.notOnDisk);
          continue;
        }
        if (this.isClosed) this.said.set(null);
        else if (answer.aside) this.said.set(putAside(answer.aside));
        else if (this.notOnDisk) this.said.set(null);
        this.isUnreadable = false;
        this.notOnDisk = null;
      }
    } finally {
      // Here and not after the promise: a value handed over right after the last one must find that nothing is being written.
      this.writing = null;
    }
  }

  /** Done when everything handed over so far was written or refused. Gives the problem when the newest is not on disk. */
  async saved(): Promise<Answer<Done>> {
    await this.ready;
    while (this.writing) await this.writing;
    return this.notOnDisk ? { problem: this.notOnDisk } : { done: true };
  }
}

@Injectable({ providedIn: 'root' })
export class KeptFormsStore {
  private readonly injector = inject(Injector);
  private readonly files = inject(SWAN_BRIDGE).forms;
  private readonly open = new Map<SwanTabId, TabKeeping>();
  /** Those of closed tabs whose file is still on its way out. */
  private readonly ending = new Set<TabKeeping>();

  constructor() {
    // The Desk may still be being made. At the end of the app it waits here, so the last words typed are handed to the main process.
    queueMicrotask(() => this.injector.get(SWAN_DESK).onSave(() => this.save()));
  }

  /** What is kept of a tab, read from its file the first time it is asked for. The same one each time, until the tab is forgotten. */
  of(tab: SwanTabId): TabKeeping {
    const known = this.open.get(tab) ?? new TabKeeping(tab, this.files);
    this.open.set(tab, known);
    return known;
  }

  /** The tab was closed: lets go of everything kept of it, in memory and on disk. */
  forget(tab: SwanTabId): void {
    const gone = this.of(tab);
    gone.end();
    this.open.delete(tab);
    this.ending.add(gone);
    void gone.saved().then(() => this.ending.delete(gone));
  }

  /** The tabs that something is kept of, for when the list of tabs itself is lost. None when the folder cannot be read. */
  async tabs(): Promise<SwanTabId[]> {
    const answer = await this.files.tabs();
    return 'problem' in answer ? [] : answer.tabs;
  }

  /** Waits for every writing under way, and answers with the problems of the tabs whose newest text is not on disk. */
  async save(): Promise<Answer<Done>> {
    const answers = await Promise.all([...this.open.values(), ...this.ending].map(one => one.saved()));
    const problems = answers.filter((answer): answer is Problem => 'problem' in answer).map(answer => answer.problem);
    return problems.length ? { problem: [...new Set(problems)].join('\n') } : { done: true };
  }
}
