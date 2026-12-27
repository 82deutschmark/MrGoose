/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The texts of one Arena tab that are not on the page yet: what was typed or brought back under Write, what the page held
 *          then, so that a box that changed meanwhile is noticed, and what was typed and then written over, so that it can come
 *          back. Kept on this computer until the page has them. Nothing here touches the page.
 * SRP/DRY check: Pass - the Drafts part of ArenaModel.swift. Filling the page is tab-fill.ts.
 */
import { computed, signal, type Signal } from '@angular/core';
import type { ArenaForm, FieldId, FormField } from '../contracts';
import { fieldId } from '../core/form-places';
import { kept } from '../kit/kept';

/** A text of the operator's that no box shows now. The id is its draft's key. */
export interface KeptText { id: string; name: string; text: string; }
type Texts = Record<string, string>;
interface Saved { texts: Texts; bases: Texts; }

const nameFor = (tab: string) => `arena.drafts.${tab}`;

/** The place, then the field, such as "Send email: body". */
export function boxName(field: FormField): string { return [field.place || field.group, field.label].filter(Boolean).join(': '); }

/** A web page's text box holds plain line breaks only, and a box of one line none. */
export function plainLines(text: string): string { return text.replace(/\r\n?/g, '\n'); }

export class TabDrafts {
  private readonly saved;
  /** Boxes whose text was put here by something other than typing, until one types in them or fills the page. */
  private readonly fresh = signal<ReadonlySet<string>>(new Set());
  private readonly replaced = signal<readonly KeptText[]>([]);

  constructor(private readonly tab: string, private readonly slug: Signal<string>, private readonly form: Signal<ArenaForm | null>) {
    this.saved = kept<Saved>(nameFor(tab), { texts: {}, bases: {} });
  }

  /** What the keys of all drafts for the page's scenario begin with. */
  private readonly start = computed(() => `${this.slug()}|${this.form()?.scenario ?? ''}|`);
  private keyOf(field: FormField): string { return this.start() + fieldId(field); }

  private change(work: (texts: Texts, bases: Texts) => void): void {
    const { texts, bases } = this.saved(), next: Saved = { texts: { ...texts }, bases: { ...bases } };
    work(next.texts, next.bases);
    this.saved.set(next);
  }

  // ── Reading ──

  draft(field: FormField): string | undefined { return this.saved().texts[this.keyOf(field)]; }
  textOf(field: FormField): string { return this.draft(field) ?? field.value; }

  /** Those whose box is on the form, by its id. */
  readonly onForm: Signal<ReadonlyMap<FieldId, string>> = computed(() => new Map((this.form()?.fields ?? []).flatMap(field => {
    const text = this.draft(field);
    return text === undefined ? [] : [[fieldId(field), text] as const];
  })));

  /** Something that Put in Page would fill in. */
  readonly canFill = computed(() => (this.form()?.fields ?? []).some(field => this.draft(field) !== undefined && !this.clashes(field)));
  readonly hasAny = computed(() => Object.values(this.saved().texts).some(Boolean));

  hasAt(slug: string, scenario: string): boolean {
    return Object.entries(this.saved().texts).some(([key, text]) => !!text && key.startsWith(`${slug}|${scenario}|`));
  }

  isFresh(field: FormField): boolean { return this.fresh().has(this.keyOf(field)); }

  /** Drafts for the scenario on the page whose box is gone, because the page was loaded again or a surface was removed. */
  readonly strays: Signal<KeptText[]> = computed(() => {
    const start = this.start(), boxes = new Set((this.form()?.fields ?? []).map(field => this.keyOf(field)));
    if (!this.form()) return [];
    return Object.entries(this.saved().texts).filter(([key, text]) => !!text && key.startsWith(start) && !boxes.has(key))
      .map(([id, text]) => {
        const [, label, , ...place] = id.slice(start.length).split('|');
        return { id, text, name: [place.join('|'), label].filter(Boolean).join(': ') };
      })
      .sort((one, other) => (one.id < other.id ? -1 : 1));
  });

  /** The page's box has another text than when the draft was typed. */
  clashes(field: FormField): boolean {
    const draft = this.draft(field), base = this.saved().bases[this.keyOf(field)];
    return draft !== undefined && !!field.value && base !== undefined && base !== field.value && draft !== field.value;
  }

  // ── Writing ──

  /** Typed by the operator. The same text as on the page is no draft. */
  write(text: string, field: FormField): void {
    const key = this.keyOf(field), clean = field.kind === null && field.lines < 2 ? text.replace(/[\r\n]+/g, ' ') : text;
    this.change((texts, bases) => {
      bases[key] = field.value;
      if (clean === field.value) { delete texts[key]; delete bases[key]; } else texts[key] = clean;
    });
    this.mark(key, false);
  }

  /** Text that did not come from the keyboard. What the operator had typed there stays in reach. */
  replace(text: string, field: FormField): void {
    const typed = this.isFresh(field) ? undefined : this.draft(field);
    this.write(text, field);
    if (this.draft(field) !== undefined) this.mark(this.keyOf(field), true);
    if (typed && typed !== this.textOf(field)) this.keepReplaced(field, typed);
  }

  keepReplaced(field: FormField, text: string): void {
    this.replaced.update(all => [...all, { id: this.keyOf(field), name: boxName(field), text }]);
  }

  private mark(key: string, isFresh: boolean): void {
    if (this.fresh().has(key) === isFresh) return;
    this.fresh.update(all => { const next = new Set(all); if (isFresh) next.add(key); else next.delete(key); return next; });
  }

  /** Text that was on a page that is about to go, or whose box is gone from it. */
  rescue(field: FormField): void {
    if (this.draft(field) !== undefined) return;
    const key = this.keyOf(field);
    this.change((texts, bases) => { texts[key] = field.value; bases[key] = field.value; });
  }

  /** The operator's choice at a clash: the draft takes the place of the page's text, or goes. */
  settle(field: FormField, keepsDraft: boolean): void {
    const key = this.keyOf(field);
    this.change((texts, bases) => { if (keepsDraft) bases[key] = field.value; else { delete texts[key]; delete bases[key]; } });
    if (!keepsDraft) this.mark(key, false);
  }

  /** The page has this text now. A draft that was changed meanwhile stays. */
  arrived(field: FormField, draft: string): void {
    const key = this.keyOf(field);
    if (this.saved().texts[key] !== draft) return;
    this.change((texts, bases) => { delete texts[key]; delete bases[key]; });
    this.mark(key, false);
  }

  discard(stray: KeptText): void { this.change((texts, bases) => { delete texts[stray.id]; delete bases[stray.id]; }); }

  // ── What was written over ──

  readonly replacedHere = computed(() => this.replaced().filter(one => one.id.startsWith(this.start())));
  /** Also those of other scenarios. */
  readonly hasReplaced = computed(() => this.replaced().length > 0);
  readonly canBringBack = computed(() => {
    const boxes = new Set((this.form()?.fields ?? []).map(field => this.keyOf(field)));
    return this.replaced().some(one => boxes.has(one.id));
  });

  /** What was typed in those boxes since then is kept in the same way. */
  bringBack(): void {
    for (const field of this.form()?.fields ?? []) {
      const key = this.keyOf(field), mine = this.replaced().filter(one => one.id === key);
      if (!mine.length) continue;
      this.replaced.update(all => all.filter(one => one.id !== key));
      for (const one of mine) { this.replace(one.text, field); this.mark(key, false); }
    }
  }
  forgetReplaced(): void { this.replaced.update(all => all.filter(one => !one.id.startsWith(this.start()))); }

  /** The tab was closed for good. */
  end(): void { localStorage.removeItem(`mg.swan.${nameFor(this.tab)}.v1`); }
}
