/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Shows the question or the right-click menu that DialogsService holds. It stands once in the shell and once in the
 *          Compare window. Return presses the usual button: the first one, or the first that takes nothing away when one does.
 * SRP/DRY check: Pass - shows and answers. The list of a menu is menu-list.component.ts.
 */
import { Component, ElementRef, computed, effect, inject, untracked, viewChild } from '@angular/core';
import { ButtonDirective } from './button.directive';
import { DialogsService } from './dialogs.service';
import { MenuListComponent } from './menu-list.component';

@Component({
  selector: 'swan-dialog-host',
  imports: [ButtonDirective, MenuListComponent],
  host: { '(document:pointerdown)': 'outside($event)', '(window:resize)': 'dialogs.menu()?.answer(null)', '(window:blur)': 'dialogs.menu()?.answer(null)' },
  template: `
    <!-- One turn for each question, so the next one is a new dialog with a new place for the keyboard. Its keys go on to the
         shell, which runs no shortcut under a question but keeps Ctrl+R from loading the app again. -->
    @for (open of questions(); track open) {
      <dialog #dialog role="alertdialog" aria-labelledby="swan-question" (cancel)="$event.preventDefault(); open.answer(null)">
        <h2 id="swan-question" tabindex="-1" [attr.autofocus]="usual() === -1 ? '' : null">{{ open.question.title }}</h2>
        @if (open.question.text) { <p>{{ open.question.text }}</p> }
        <div class="buttons">
          @for (button of open.question.buttons; track button.id; let index = $index) {
            <button swanButton size="large" type="button" [look]="index === usual() ? 'prominent' : 'normal'" [class.danger]="button.danger" [attr.autofocus]="index === usual() ? '' : null"
              (click)="open.answer(button.id)">{{ button.label }}</button>
          }
        </div>
      </dialog>
    }
    @if (dialogs.menu(); as menu) {
      @for (one of [menu]; track one) {
        <swan-menu-list [entries]="one.entries" [anchor]="{ left: one.point.x, right: one.point.x, top: one.point.y, bottom: one.point.y }" (picked)="pick($event)" (closed)="pick(null)" />
      }
    }
  `,
  styles: `
    :host { display: contents; }
    dialog { width: 380px; max-width: calc(100vw - 32px); max-height: calc(100vh - 32px); margin: auto; padding: 16px; overflow: auto; border: 0; border-radius: 8px; background: var(--swan-panel);
      box-shadow: var(--swan-float); color: var(--swan-text); font: 12px/1.4 var(--swan-sans); }
    dialog::backdrop { background: color-mix(in srgb, var(--swan-text) 25%, transparent); }
    h2 { font-size: 13px; outline: none; overflow-wrap: anywhere; }
    p { margin-top: 6px; white-space: pre-line; overflow-wrap: anywhere; user-select: text; }
    .buttons { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; margin-top: 16px; }
    .danger { color: var(--swan-problem); }
  `,
})
export class DialogHostComponent {
  protected readonly dialogs = inject(DialogsService);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly questions = computed(() => { const open = this.dialogs.question(); return open ? [open] : []; });
  /** The button Return presses, or -1 when every one takes something away. */
  protected readonly usual = computed(() => this.questions()[0]?.question.buttons.findIndex(button => !button.danger) ?? -1);
  /** Who had the keyboard before a right-click menu. */
  private before: Element | null = null;

  constructor() {
    effect(() => {
      const dialog = this.dialog()?.nativeElement;
      if (dialog && !dialog.open) untracked(() => dialog.showModal());
    });
    effect(() => { if (this.dialogs.menu()) this.before = document.activeElement; });
  }

  protected pick(id: string | null): void {
    if (this.before instanceof HTMLElement && this.before !== document.body) this.before.focus({ preventScroll: true });
    this.dialogs.menu()?.answer(id);
  }

  protected outside(event: Event): void {
    const menu = this.dialogs.menu();
    if (menu && !event.composedPath().some(one => one instanceof Element && one.localName === 'swan-menu-list')) menu.answer(null);
  }
}
