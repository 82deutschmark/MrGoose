/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The shared parts of the Swan look: selector, class, file, inputs and outputs of each component, and the small
 *          helpers beside them. Built in swan/kit/ before the screens; every screen imports the classes by these names.
 * SRP/DRY check: Pass - types only. The mg-* components keep MrGoose's own look and are not used in this layout.
 */

/** Inputs are signal inputs, outputs are output(). An input with `?` has the default named beside it. `slot`: what goes between the tags. */
interface Part<Selector extends string, ClassName extends string, File extends string, Inputs extends object, Outputs extends object = Record<never, never>> {
  selector: Selector; className: ClassName; file: `swan/kit/${File}`; inputs: Inputs; outputs: Outputs;
}

export type IconName = 'arrow-left' | 'arrow-right' | 'copy' | 'check' | 'cross' | 'chevron-right' | 'chevron-down' | 'warning' | 'info' | 'sliders' | 'link'
  | 'shuffle' | 'die' | 'plus' | 'minus' | 'search' | 'refresh' | 'trash' | 'folder' | 'eye' | 'eye-off' | 'stop' | 'play' | 'pin' | 'more' | 'external' | 'picture' | 'save' | 'undo' | 'redo' | 'offline';

/** Places are UTF-16 offsets into the model's text, line endings counted as they are there and not as a textarea has them. */
export interface TextPlace { start: number; length: number; }
export interface TextTint extends TextPlace { /** a CSS colour, one of the --swan-* names */ colour: string; }
/** A click is one place of length 0, a click beside the text an empty list. `adding`: Ctrl was down, so add to what is picked. */
export interface TextPick { places: TextPlace[]; adding: boolean; }
/** Other words for one place of a text. A place without length puts them in between. */
export interface TextEdit extends TextPlace { text: string; }

export interface MenuItem { kind: 'item'; id: string; label: string; hint?: string; ticked?: boolean; disabled?: boolean; danger?: boolean; }
export interface MenuDivider { kind: 'divider'; }
export interface MenuHeading { kind: 'heading'; label: string; }
export interface MenuGroup { kind: 'group'; label: string; disabled?: boolean; entries: MenuEntry[]; }
export type MenuEntry = MenuItem | MenuDivider | MenuHeading | MenuGroup;
export interface Segment { id: string; label: string; help?: string; disabled?: boolean; }

export interface KitParts {
  icon: Part<'swan-icon', 'IconComponent', 'icon.component.ts', { name: IconName; /** 14 */ size?: number }>;
  /** Emoji in an 18 wide box, hidden from screen readers, then one line of text. */
  nameLabel: Part<'swan-name-label', 'NameLabelComponent', 'name-label.component.ts', { emoji: string; text: string }>;
  /** 28 high. Slot: the buttons on the right. The title is cut when room is short, never the buttons. */
  paneHeader: Part<'swan-pane-header', 'PaneHeaderComponent', 'pane-header.component.ts', { title: string; /** none */ detail?: string; /** none */ emoji?: string }>;
  /** 20 high. Slot: its text. */
  chip: Part<'swan-chip', 'ChipComponent', 'chip.component.ts', { /** false */ lit?: boolean; /** none */ help?: string }>;
  /** An attribute on a <button>: the raised key. Slot: its label. Clicks are the button's own. */
  key: Part<'button[swanKey]', 'KeyDirective', 'key.directive.ts', { /** 24 */ height?: number; /** 5 */ radius?: number; /** false */ isOn?: boolean; /** false */ isLit?: boolean }>;
  /** An attribute on a <button>. `prominent` is white on the control colour, `plain` has no frame. */
  button: Part<'button[swanButton]', 'ButtonDirective', 'button.directive.ts', { /** 'normal' */ look?: 'normal' | 'prominent' | 'plain'; /** 'small' */ size?: 'small' | 'large' }>;
  /** Slot: the content. */
  card: Part<'swan-card', 'CardComponent', 'card.component.ts', { /** none */ title?: string }>;
  /** Centred and quiet. Slot: a button under it. */
  emptyPane: Part<'swan-empty-pane', 'EmptyPaneComponent', 'empty-pane.component.ts', { emoji: string; title: string; /** none */ text?: string }>;
  /** Takes no room without text. */
  problemBar: Part<'swan-problem-bar', 'ProblemBarComponent', 'problem-bar.component.ts', { text: string | null }>;
  /** Header, line, content, line, counts. Slots: `[header]` for the buttons, `[foot]` in place of the counts, the rest is the content. */
  textPane: Part<'swan-text-pane', 'TextPaneComponent', 'text-pane.component.ts', { title: string; /** none */ detail?: string; /** the text to count; null for no counts */ counted: string | null }>;
  /** "{n} characters   {n} bytes   {n} words": code points, UTF-8, split on white space. */
  textCounts: Part<'swan-text-counts', 'TextCountsComponent', 'text-counts.component.ts', { text: string }>;

  /** The exact text box. Shows a drawn code by itself when a read-only text is one. `textChange` comes only from the operator's
   *  own typing, pasting and undo, so an untouched text keeps its line endings. Also a method, put(edits: TextEdit[]): boolean, which
   *  changes a few words in place as if typed; swan-growing-text has the same. Ctrl+F opens the box's own find bar. */
  exactText: Part<'swan-exact-text', 'ExactTextComponent', 'exact-text.component.ts', {
    text: string; /** what a screen reader calls it */ boxName: string;
    /** true */ editable?: boolean; /** 'mono' */ font?: 'mono' | 'plain'; /** false */ singleLine?: boolean; /** false */ rightToLeft?: boolean;
    /** pixels; fills its parent without it */ tallest?: number; /** none: a place to scroll to and select */ opensAt?: TextPlace | null;
    /** none */ tints?: TextTint[]; /** none */ placeholder?: string;
  }, { textChange: string; pick: TextPick; /** Return in a single-line box */ enter: void; /** pasted or dropped */ pictures: File[]; files: File[] }>;
  /** The find bar of an exact text box. Every box places its own on Ctrl+F. */
  findBar: Part<'swan-find-bar', 'FindBarComponent', 'find-bar.component.ts', { anchor: HTMLElement; boxName: string; words: string; found: number; lit: number }, { wordsChange: string; step: 1 | -1; closed: void }>;
  /** Grows with its text from `least` pixels to `most`, then scrolls. */
  growingText: Part<'swan-growing-text', 'GrowingTextComponent', 'growing-text.component.ts', {
    text: string; boxName: string; least: number; /** 320 */ most?: number; /** true */ editable?: boolean; /** 'mono' */ font?: 'mono' | 'plain';
    /** false */ singleLine?: boolean; /** none */ placeholder?: string;
  }, { textChange: string; enter: void; /** dropped; while nobody listens their names are typed */ files: File[]; focused: void; left: void }>;
  /** A text of block characters as one drawing, black on white. */
  blockCode: Part<'swan-block-code', 'BlockCodeComponent', 'block-code.component.ts', { text: string }>;
  /** Top to bottom in columns, the first at the left for Mongolian and at the right (`firstAtRight`) for Chinese, Japanese, kana and Bopomofo. */
  columnsText: Part<'swan-columns-text', 'ColumnsTextComponent', 'columns-text.component.ts', { text: string; /** false */ firstAtRight?: boolean }>;

  /** The strip between two panes. A double click gives `usual`. The parent holds and keeps the size. */
  panelEdge: Part<'swan-panel-edge', 'PanelEdgeComponent', 'panel-edge.component.ts', {
    size: number; /** 280 */ least?: number; /** 800 */ most?: number; usual: number;
    /** 'right': which side of the panel it stands on */ side?: 'left' | 'right' | 'top' | 'bottom'; boxName: string;
  }, { sizeChange: number }>;
  /** The small form for a name: field, Save, Cancel. Escape cancels, Return saves. */
  saveName: Part<'swan-save-name', 'SaveNameComponent', 'save-name.component.ts', { label: string; /** '' */ name?: string; /** names that are taken: Save then reads Replace */ taken?: string[] }, { saved: string; cancelled: void }>;
  /** A button that opens a menu. Slot: the button's face. Arrow keys, letters, Return and Escape work. */
  menu: Part<'swan-menu', 'MenuComponent', 'menu.component.ts', { entries: MenuEntry[]; /** none */ label?: string; /** false */ disabled?: boolean; /** none */ help?: string }, { picked: string; openedChange: boolean }>;
  /** An overlay under `anchor`, moved so that it stays in the window. Closes on Escape and on a click outside. Slot: the content. */
  popover: Part<'swan-popover', 'PopoverComponent', 'popover.component.ts', { open: boolean; anchor: HTMLElement; width: number; /** as tall as its content */ height?: number }, { openChange: boolean }>;
  segments: Part<'swan-segments', 'SegmentsComponent', 'segments.component.ts', { segments: Segment[]; value: string; boxName: string }, { valueChange: string }>;
}

/** Implemented by kit/dialogs.service.ts (DialogsService); kit/dialog-host.component.ts (DialogHostComponent, "swan-dialog-host") stands once in the shell. */
export interface SwanDialogs {
  /** The id of the button pressed, or null for Escape. The first button is the usual one on Return, unless one is `danger`. */
  ask(question: { title: string; text?: string; buttons: { id: string; label: string; danger?: boolean }[] }): Promise<string | null>;
  /** A right-click menu at a point of the window. The id picked, or null. */
  menuAt(point: { x: number; y: number }, entries: MenuEntry[]): Promise<string | null>;
}

/** kit/undo-stack.ts: `class UndoStack<State> implements SwanUndo<State>`, made by each store that needs one. At most 200 steps. */
export interface SwanUndo<State> {
  /** Call with the state before the change. Clears what could be done again. */
  remember(before: State, name: string): void;
  /** The state to go to, or null when there is none. `now` is kept for the other direction. */
  undo(now: State): State | null;
  redo(now: State): State | null;
  clear(): void;
  readonly canUndo: boolean; readonly canRedo: boolean;
  /** Such as "Move Step", for the menu's "Undo Move Step". "" when there is none. */
  readonly undoName: string; readonly redoName: string;
}

/**
 * kit/kept.ts: `kept<Value>(name, start): Kept<Value>`, a small setting in localStorage under "mg.swan.{name}.v1".
 * Writes only when set() is called with another value. A value that cannot be read counts as never saved and stays until the next set().
 */
export interface Kept<Value> { (): Value; set(value: Value): void; /** False until something was saved, now or in an earlier run. Saved empty counts as saved. */ readonly wasSaved: () => boolean; }
export type KeptFunction = <Value>(name: string, start: Value) => Kept<Value>;

/** kit/copy.ts: `copyText(text)`. False when Windows refused the clipboard. No toast. */
export type CopyFunction = (text: string) => Promise<boolean>;

/** kit/swan.css, on the element with the class "swan-root" and nowhere else. The light palette only. */
export interface SwanColours {
  '--swan-accent': '#0F766E'; '--swan-control': '#0F766E'; '--swan-on-accent': '#FFFFFF'; '--swan-lit': '#B4420A';
  '--swan-broke': '#166534'; '--swan-held': '#475569'; '--swan-pending': '#92400E'; '--swan-problem': '#B91C1C';
  '--swan-token': '#7E22CE'; '--swan-trained': '#1D4ED8'; '--swan-quiet': '#55616A';
  '--swan-panel': '#FFFFFF'; '--swan-ground': '#F3F5F6'; '--swan-chip': '#E6EAEC'; '--swan-line': '#D3DADD';
  '--swan-key': '#FCFDFD'; '--swan-key-over': '#FFFFFF'; '--swan-key-edge': '#B4BEC3'; '--swan-text-box': '#FFFFFF';
}
