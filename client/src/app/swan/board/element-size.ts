/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The size of the component that asks, as a signal that follows it. Zero until it is on the page.
 * SRP/DRY check: Pass - one observer and nothing else. The kit has none.
 */
import { DestroyRef, ElementRef, type Signal, inject, signal } from '@angular/core';

export interface ElementSize { width: number; height: number; }

/** Call it while the component is made. */
export function elementSize(): Signal<ElementSize> {
  const size = signal<ElementSize>({ width: 0, height: 0 }), host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const watcher = new ResizeObserver(() => size.set({ width: host.clientWidth, height: host.clientHeight }));
  watcher.observe(host);
  inject(DestroyRef).onDestroy(() => watcher.disconnect());
  return size.asReadonly();
}
