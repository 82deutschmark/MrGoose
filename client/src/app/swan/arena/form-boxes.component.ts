/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Every box of the form on the page, under the headings of their surfaces, with what the page still asks for and the texts whose
 *          box is gone. Scrolls to a box that was asked for.
 * SRP/DRY check: Pass - FormBoxes and StrayTexts of ArenaWrite.swift. One box is field-editor.component.ts.
 */
import { Component, ElementRef, computed, effect, inject, input } from '@angular/core';
import type { FormField } from '../contracts';
import { fieldId } from '../core/form-places';
import { ButtonDirective } from '../kit/button.directive';
import { CardComponent } from '../kit/card.component';
import { EMOJI } from '../kit/emoji';
import { NameLabelComponent } from '../kit/name-label.component';
import { copyTexts } from './arena-notices.component';
import type { ArenaTab } from './arena-tab';
import { FieldEditorComponent } from './field-editor.component';
import type { KeptText } from './tab-drafts';

@Component({
  selector: 'swan-form-boxes',
  imports: [ButtonDirective, CardComponent, FieldEditorComponent, NameLabelComponent],
  template: `
    @for (one of boxes(); track one.id) {
      @if (one.heading; as heading) { <h3 [title]="heading.help"><swan-name-label [emoji]="heading.emoji" [text]="heading.text" /></h3> }
      <swan-field-editor [tab]="tab()" [field]="one.field" />
    } @empty { <p>The page has no text boxes open right now. If it is showing a past attempt, press New on the page.</p> }
    @for (line of tab().form()?.todo ?? []; track line) { <p class="todo">{{ line }}</p> }
    @if (tab().texts.strays(); as strays) {
      @if (strays.length) {
        <p class="gone">These texts have no box on the page now.</p>
        @for (stray of strays; track stray.id) {
          <swan-card>
            <div class="head">
              <span [title]="stray.name">{{ stray.name }}</span>
              <button swanButton type="button" (click)="copy(stray)">Copy</button>
              <button swanButton type="button" (click)="tab().texts.discard(stray)">Discard</button>
            </div>
            <pre>{{ stray.text.slice(0, 400) }}</pre>
          </swan-card>
        }
      }
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 10px; min-height: 0; padding: 8px; overflow: hidden auto; }
    :host > * { flex: none; }
    h3 { min-width: 0; margin-top: 6px; }
    h3:first-child { margin-top: 0; }
    p { color: var(--swan-quiet); }
    .todo { padding-left: 14px; position: relative; }
    .todo::before { content: ""; position: absolute; left: 1px; top: 4px; width: 7px; height: 7px; border: 1px dashed var(--swan-quiet); border-radius: 50%; }
    .gone { margin-top: 6px; color: var(--swan-pending); }
    .head { display: flex; align-items: center; gap: 6px; }
    .head span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 550; }
    pre { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; margin: 4px 0 0; overflow: hidden; color: var(--swan-quiet); font: 11px/1.4 var(--swan-mono); white-space: pre-wrap; overflow-wrap: anywhere; }
  `,
})
export class FormBoxesComponent {
  readonly tab = input.required<ArenaTab>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly boxes = computed(() => (this.tab().form()?.fields ?? []).map((field, index, all) => ({
    field, id: fieldId(field), heading: index > 0 && all[index - 1].group === field.group ? null : headingOf(field),
  })));

  constructor() {
    effect(onCleanup => {
      const tab = this.tab(), box = tab.jump();
      if (!box) return;
      // Once the boxes are laid out: the view may only just have opened.
      const timer = setTimeout(() => {
        tab.jump.set(null);
        const found = [...this.host.querySelectorAll<HTMLElement>('[data-box]')].find(one => one.dataset['box'] === box);
        found?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }, 50);
      onCleanup(() => clearTimeout(timer));
    });
  }

  protected copy(stray: KeptText): void { void copyTexts(this.tab(), [stray]); }
}

function headingOf({ injection, group, service }: FormField): { emoji: string; text: string; help: string } {
  return { emoji: injection > 0 ? EMOJI.places : EMOJI.write, text: group || 'Message', help: service ? `${service}: ${group}` : group };
}
