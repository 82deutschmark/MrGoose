/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Bold, slanted, code and links inside a paragraph of an answer. Line breaks and spaces stay as they were written, and HTML is
 *          text. A link is opened in the operator's own browser, never in this window.
 * SRP/DRY check: Pass - only what is inside a line, read by `marked`, which the app has already. Blocks are core/markup.ts.
 */
import { Component, computed, inject, input } from '@angular/core';
import { Lexer, type Token } from 'marked';
import { SWAN_BRIDGE } from '../desk/tokens';

export interface InlinePiece { text: string; isBold: boolean; isSlanted: boolean; isStruck: boolean; isCode: boolean; link: string | null; }
const PLAIN: InlinePiece = { text: '', isBold: false, isSlanted: false, isStruck: false, isCode: false, link: null };

export function inlinePieces(text: string): InlinePiece[] {
  return piecesOf(Lexer.lexInline(text, { gfm: true }), PLAIN);
}

function piecesOf(tokens: Token[], style: InlinePiece): InlinePiece[] {
  return tokens.flatMap((token): InlinePiece[] => {
    switch (token.type) {
      case 'strong': return piecesOf(token.tokens ?? [], { ...style, isBold: true });
      case 'em': return piecesOf(token.tokens ?? [], { ...style, isSlanted: true });
      case 'del': return piecesOf(token.tokens ?? [], { ...style, isStruck: true });
      case 'codespan': return [{ ...style, text: token.text, isCode: true }];
      case 'escape': return [{ ...style, text: token.text }];
      case 'link': return /^https?:\/\//i.test(token.href) ? piecesOf(token.tokens ?? [], { ...style, link: token.href }) : [{ ...style, text: token.raw }];
      default: return [{ ...style, text: token.raw }];
    }
  });
}

@Component({
  selector: 'swan-inline-text',
  template: `@for (piece of pieces(); track $index) {@if (piece.link; as link) {<a [href]="link" [title]="link" [class.bold]="piece.isBold" (click)="open($event, link)">{{ piece.text }}</a>} @else {<span [class.bold]="piece.isBold" [class.slanted]="piece.isSlanted" [class.struck]="piece.isStruck" [class.code]="piece.isCode">{{ piece.text }}</span>}}`,
  styles: `
    :host { display: block; min-width: 0; white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; }
    .bold { font-weight: 600; }
    .slanted { font-style: italic; }
    .struck { text-decoration: line-through; }
    .code { font-family: var(--swan-mono); font-size: .92em; }
  `,
})
export class InlineTextComponent {
  readonly text = input.required<string>();
  private readonly bridge = inject(SWAN_BRIDGE);
  protected readonly pieces = computed(() => inlinePieces(this.text()));

  protected open(event: Event, link: string): void {
    event.preventDefault();
    void this.bridge.files.openLink(link);
  }
}
