/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The keyboard in a list where one entry is picked: Up, Down, Home and End pick another one, as in a list on the Mac. It goes
 *          on the element with role="listbox"; its entries are buttons with role="option", of which only the picked one can be reached
 *          with Tab. Used by the shelf of the Library and the worlds of the Dossier.
 * SRP/DRY check: Pass - keys only. Picking is the click of the entry itself. The menus in kit/ have keys of their own.
 */
import { Directive, ElementRef, inject } from '@angular/core';

@Directive({ selector: '[swanListKeys]', host: { role: 'listbox', '(keydown)': 'press($event)' } })
export class ListKeysDirective {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected press(event: KeyboardEvent): void {
    if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    const entries = Array.from(this.host.querySelectorAll<HTMLElement>('[role="option"]'));
    const at = entries.findIndex(entry => entry === document.activeElement);
    const target = event.key === 'ArrowDown' ? at + 1 : event.key === 'ArrowUp' ? Math.max(0, at - 1) : event.key === 'Home' ? 0 : event.key === 'End' ? entries.length - 1 : -1;
    if (at < 0 || target < 0) return;
    event.preventDefault();
    const next = entries[Math.min(target, entries.length - 1)];
    next.focus();
    if (next !== entries[at]) next.click();
  }
}
