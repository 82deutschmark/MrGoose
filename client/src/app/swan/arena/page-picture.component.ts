/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The live picture of an Arena page, and the operator's mouse and keyboard on it. Chrome itself has the page; this draws its
 *          frames and hands on what is done on them, in order. The page's own Send cannot be pressed here: the main process answers
 *          `use-send`, and then the app's Send button is lit. Where the picture stands still, clicks need Bring Forward.
 * SRP/DRY check: Pass - drawing and listening only. What an event means is page-input.ts. One picture at a time, by contract.
 */
import { Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import type { PageFrame, PictureMode } from '../contracts';
import { SWAN_BRIDGE } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import type { ArenaTab } from './arena-tab';
import { InputLine, keyInputs, modifiersOf, mouseInput, pointOn, type PagePoint } from './page-input';
import { isProblem } from './page-jobs';

/** A window that is being resized settles before the picture starts anew. */
const SETTLE_MS = 180;
const LINE_HEIGHT = 40;

@Component({
  selector: 'swan-page-picture',
  imports: [ButtonDirective],
  host: { '(window:mouseup)': 'release($event)' },
  template: `
    <canvas #canvas tabindex="0" role="application" aria-label="The Arena page" [class.waiting]="!hasFrame()"
      (mousedown)="press($event)" (mousemove)="move($event)" (wheel)="turn($event)" (keydown)="key($event)" (keyup)="key($event)" (paste)="paste($event)"
      (contextmenu)="$event.preventDefault()"></canvas>
    @if (problem(); as problem) {
      <div class="over"><p>{{ problem }}</p><button swanButton type="button" (click)="again()">Try Again</button></div>
    } @else if (!hasFrame()) { <div class="over quiet" role="status">{{ tab().page() ? 'Waiting for the picture of the page…' : 'Opening the Arena…' }}</div> }
    @if (mode() === 'still') {
      <div class="still"><span>The picture stands still on this computer. Bring the page forward to click on it.</span><button swanButton type="button" (click)="again()">New Picture</button></div>
    }
  `,
  styles: `
    :host { position: relative; display: block; min-width: 0; min-height: 0; overflow: hidden; background: var(--swan-panel); }
    canvas { display: block; width: 100%; height: 100%; object-fit: contain; object-position: 0 0; outline-offset: -2px; }
    .waiting { visibility: hidden; }
    .over { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 8px; padding: 12px; background: var(--swan-panel); }
    .over p { max-width: 70ch; color: var(--swan-problem); }
    .quiet { color: var(--swan-quiet); }
    .still { position: absolute; inset: auto 0 0; display: flex; align-items: center; gap: 8px; padding: 5px 8px; border-top: 1px solid var(--swan-line); background: var(--swan-panel); color: var(--swan-pending); }
    .still span { flex: 1; min-width: 0; }
  `,
})
export class PagePictureComponent {
  readonly tab = input.required<ArenaTab>();
  private readonly bridge = inject(SWAN_BRIDGE);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  private readonly size = signal({ width: 0, height: 0 }, { equal: (one, other) => one.width === other.width && one.height === other.height });
  private readonly asked = signal(0);
  protected readonly mode = signal<PictureMode>('live');
  protected readonly problem = signal<string | null>(null);
  protected readonly hasFrame = signal(false);
  private readonly isOpen = computed(() => this.tab().page() !== null);
  /** The page's own size, whatever size its picture has. */
  private page = { width: 0, height: 0 };
  private isDrawing = false;
  private isPressed = false;
  private lastPoint: PagePoint = { x: 0, y: 0 };
  private line = this.lineTo('');
  private isGone = false;

  constructor() {
    const sizes = new ResizeObserver(([{ contentRect }]) => this.size.set({ width: Math.round(contentRect.width), height: Math.round(contentRect.height) }));
    afterNextRender(() => sizes.observe(this.host));
    const stop = this.bridge.picture.onFrame(frame => void this.draw(frame));
    inject(DestroyRef).onDestroy(() => {
      this.isGone = true;
      sizes.disconnect();
      stop();
      this.line.clear();
      void this.bridge.picture.stop();
    });

    effect(() => {
      const { id } = this.tab();
      this.tab().opened();
      untracked(() => { this.hasFrame.set(false); this.isPressed = false; this.line.clear(); this.line = this.lineTo(id); });
    });
    effect(onCleanup => {
      const tab = this.tab(), { width, height } = this.size();
      tab.opened();
      this.asked();
      if (!this.isOpen() || width < 1 || height < 1) return;
      let isOn = true;
      const timer = setTimeout(() => void this.start(tab.id, width, height, () => isOn && !this.isGone), SETTLE_MS);
      onCleanup(() => { isOn = false; clearTimeout(timer); });
    });
  }

  private async start(tabId: string, width: number, height: number, isOn: () => boolean): Promise<void> {
    const answer = await this.bridge.picture.start({ tabId, width, height, scale: devicePixelRatio });
    if (!isOn()) return;
    this.problem.set(isProblem(answer) ? answer.problem : null);
    if (isProblem(answer)) return;
    this.mode.set(answer.mode);
    if (answer.mode === 'live') return;
    const frame = await this.bridge.picture.still({ tabId });
    if (!isOn()) return;
    if (isProblem(frame)) this.problem.set(frame.problem); else await this.draw(frame);
  }

  again(): void { this.problem.set(null); this.asked.update(count => count + 1); }

  /** One at a time: a frame that comes while the last is still being drawn is let go. */
  private async draw(frame: PageFrame): Promise<void> {
    if (frame.tabId !== this.tab().id || this.isDrawing) return;
    this.isDrawing = true;
    try {
      const picture = await createImageBitmap(new Blob([frame.jpeg.slice()], { type: 'image/jpeg' }));
      // Another tab may have come to the front meanwhile.
      if (!this.isGone && frame.tabId === this.tab().id) {
        const canvas = this.canvas().nativeElement;
        if (canvas.width !== picture.width || canvas.height !== picture.height) [canvas.width, canvas.height] = [picture.width, picture.height];
        canvas.getContext('2d')?.drawImage(picture, 0, 0);
        this.page = { width: frame.width, height: frame.height };
        this.hasFrame.set(true);
        this.problem.set(null);
      }
      picture.close();
    } catch (error) { console.error('A picture of the page could not be drawn.', error); } finally { this.isDrawing = false; }
  }

  // ── The operator's hand ──

  private lineTo(tabId: string): InputLine {
    return new InputLine(events => this.bridge.input.pass({ tabId, events }), ({ problem, code }) => {
      const tab = this.tab();
      if (tab.id !== tabId || this.isGone) return;
      if (code === 'use-send') tab.litSend.set(true);
      tab.offersPage.set(!code);
      tab.problem.set(problem);
    });
  }

  private readonly takes = (event: Event): boolean => event.isTrusted && this.mode() === 'live' && this.hasFrame() && !this.problem();

  /** The picture keeps its shape, so beside or below it can be room that is not the page. */
  private pointOf(event: MouseEvent): PagePoint | null {
    const { left, top, width, height } = this.canvas().nativeElement.getBoundingClientRect(), { page } = this;
    if (!page.width || !page.height) return null;
    const scale = Math.min(width / page.width, height / page.height);
    const point = pointOn({ left, top, width: page.width * scale, height: page.height * scale }, page, event);
    if (point) this.lastPoint = point;
    return point;
  }

  protected press(event: MouseEvent): void {
    event.preventDefault();
    this.canvas().nativeElement.focus({ preventScroll: true });
    const at = this.takes(event) && this.pointOf(event), press = at && mouseInput('down', event, at);
    if (!press) return;
    this.isPressed = true;
    this.line.add(press);
  }

  /** Also when the mouse is let go beside the picture, or the page would think that it is still held. */
  protected release(event: MouseEvent): void {
    if (!this.isPressed || !event.isTrusted) return;
    this.isPressed = event.buttons !== 0;
    const release = mouseInput('up', event, this.pointOf(event) ?? this.lastPoint);
    if (release) this.line.add(release);
  }

  protected move(event: MouseEvent): void {
    const at = this.takes(event) && this.pointOf(event);
    if (at) this.line.add({ type: 'move', ...at, modifiers: modifiersOf(event) });
  }

  protected turn(event: WheelEvent): void {
    event.preventDefault();
    const at = this.takes(event) && this.pointOf(event), by = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE_HEIGHT : 1;
    if (at) this.line.add({ type: 'wheel', ...at, dx: event.deltaX * by, dy: event.deltaY * by, modifiers: modifiersOf(event) });
  }

  protected key(event: KeyboardEvent): void {
    if (!this.takes(event)) return;
    const inputs = keyInputs(event);
    if (!inputs.length) return;
    event.preventDefault();
    event.stopPropagation();
    for (const one of inputs) this.line.add(one);
  }

  protected paste(event: ClipboardEvent): void {
    const text = event.clipboardData?.getData('text/plain');
    if (!text || !this.takes(event)) return;
    event.preventDefault();
    this.line.add({ type: 'text', text });
  }
}
