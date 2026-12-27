/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Knows which box somebody wrote in last: one of the app's own on Arena and Chat, or one on the Arena page. The app's box
 *          keeps its cursor while something else has the keyboard. The page can be written on in two ways, in its picture inside
 *          the app and in the real Chrome window, so leaving this window counts as going to the page too; whether a box there was
 *          really used is for the page to say. Coming back to the window gives the keyboard to the old box again, which is no use of it.
 * SRP/DRY check: Pass - the first half of MarkerBoardModel.swift (watch and keyboardMoved). It reads nothing from the page and
 *          writes nowhere.
 */

/** The places with boxes a marker can go into. Every exact text box has a name, also on screens and in parts that take no markers. */
const SCREENS = 'swan-arena-screen, swan-chat-screen';
const OTHER_PARTS = 'swan-try-bar, swan-site-bar, swan-arena-attempts, swan-arena-brief, swan-past-button, swan-past-strip, swan-marker-column';
const PAGE = 'swan-arena-page';

export interface AppBox { element: HTMLTextAreaElement; name: string; }

export class BoxWatch {
  private box: HTMLTextAreaElement | null = null;
  private usedAt = 0;
  private onPage = false;
  /** What had the keyboard in the page's picture. */
  private pagePart: HTMLElement | null = null;
  private isAway = false;
  private readonly stopping = new AbortController();

  /** `moved` is told whenever somebody goes to another box, or to the page. */
  constructor(private readonly moved: () => void, private readonly now: () => number = Date.now) {
    const { signal } = this.stopping;
    document.addEventListener('focusin', event => { if (!this.isAway) this.went(event.target); }, { signal });
    // The box may have the keyboard already, when somebody comes back to it from Chrome.
    document.addEventListener('pointerdown', event => { if (boxAt(event.target)) this.went(event.target); }, { signal, capture: true });
    document.addEventListener('input', event => { if (event.target === this.box && this.onPage) this.went(event.target); }, { signal, capture: true });
    window.addEventListener('blur', () => {
      this.isAway = true;
      this.onPage = true;
      this.moved();
    }, { signal });
    // The old box gets the keyboard right after the window does, before anything else can run.
    window.addEventListener('focus', () => setTimeout(() => { this.isAway = false; }), { signal });
  }

  /** The app's box that was written in last, if it is still there. */
  get appBox(): AppBox | null {
    return this.box?.isConnected && boxAt(this.box) ? { element: this.box, name: this.box.dataset['swanBox']! } : null;
  }
  /** When it was. A box of the page counts only if it was used after that. */
  get since(): number { return this.usedAt; }
  /** The page has had the keyboard after that box, or may have. */
  get isOnPage(): boolean { return this.onPage; }
  /** The page is beside the writing now. */
  get showsPage(): boolean { return document.querySelector(PAGE) !== null; }

  /** Gives the page's picture the keyboard back, after a key of the column took it. */
  backToPage(): void { if (this.pagePart?.isConnected) this.pagePart.focus({ preventScroll: true }); }

  stop(): void { this.stopping.abort(); }

  private went(target: EventTarget | null): void {
    const box = boxAt(target);
    if (box) {
      [this.box, this.usedAt, this.onPage] = [box, this.now(), false];
    } else if (target instanceof HTMLElement && target.closest(PAGE)) {
      this.pagePart = target;
      this.onPage = true;
    } else return;   // the search, a button, another list: the place you were writing in stays
    this.moved();
  }
}

function boxAt(target: EventTarget | null): HTMLTextAreaElement | null {
  return target instanceof HTMLTextAreaElement && !!target.dataset['swanBox'] && !target.readOnly && !target.disabled
    && target.closest(SCREENS) && !target.closest(OTHER_PARTS) ? target : null;
}
