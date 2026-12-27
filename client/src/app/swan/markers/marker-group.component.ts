/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: One group of the marker column: its header with what is true of everybody in it, and its cards. Usernames, channels and posts
 *          are only names, so they stand as close together as they fit, in the Arena's order; names that are easy to mix up stay
 *          where they are and say so.
 * SRP/DRY check: Pass - GroupHeader, MarkerCard and NameGrid in MarkerBoardView.swift. Groups, jobs and pairs come from
 *          tools/marker-board.ts.
 */
import { Component, computed, input } from '@angular/core';
import { REASON_TEXT, markedPieces, namingText, type Lookalike, type MarkerCard, type MarkerGroup } from '../../tools/marker-board';
import { MarkerKeyComponent, type NamePiece } from './marker-key.component';

interface GridKey { marker: string; spoken: string; more: string; pieces: NamePiece[]; }

/** The keys of a group of names. More than one form of a name is not expected there, but none may be left out. */
export function gridKeys(cards: readonly MarkerCard[], pairs: readonly Lookalike[]): GridKey[] {
  return cards.flatMap(card => {
    const others = pairs.flatMap(({ first, second, reason }) => first.card === card.id ? [{ own: first, other: second, reason }]
      : second.card === card.id ? [{ own: second, other: first, reason }] : []);
    const more = others.map(({ other, reason }) => `\nEasy to mix up with ${other.name}: ${REASON_TEXT[reason]}`).join('');
    return card.forms.map(form => ({
      marker: form.marker, spoken: card.title, more,
      pieces: card.forms.length === 1 ? markedPieces(card.title, others.flatMap(({ own }) => own.differs)) : [{ text: `${card.title} ${form.label}`, differs: false }],
    }));
  });
}

@Component({
  selector: 'swan-marker-group',
  imports: [MarkerKeyComponent],
  template: `
    <h3>
      <span class="title"><strong>{{ group().title }}</strong>
        @if (header().name) { <span class="name">{{ header().name }}</span> }
        @if (header().role) { <span class="cut" [title]="header().role">{{ header().role }}</span> }</span>
      @if (header().changes) { <span>{{ header().changes }}</span> }
    </h3>
    @if (grid(); as keys) {
      <div class="flow">@for (key of keys; track key.marker) { <swan-marker-key [marker]="key.marker" [spoken]="key.spoken" [more]="key.more" [pieces]="key.pieces" /> }</div>
    } @else {
      @for (card of group().cards; track card.id) {
        @let about = aboutOf(card);
        @if (card.forms.length === 1) {
          <div class="line"><swan-marker-key [marker]="card.forms[0].marker" [spoken]="card.title" [pieces]="[{ text: card.title, differs: false }]" />
            @if (about) { <span class="cut" [title]="about">{{ about }}</span> }</div>
        } @else {
          <div class="person" [class.bare]="isOneCard()">
            @if (!isOneCard()) {
              <div class="line"><span class="who">{{ card.title }}</span>@if (about) { <span class="cut" [title]="about">{{ about }}</span> }</div>
            }
            <div class="flow">
              @for (form of card.forms; track form.marker) { <swan-marker-key [marker]="form.marker" [spoken]="card.title + ', ' + form.label" [pieces]="[{ text: form.label, differs: false }]" /> }
            </div>
          </div>
        }
      }
    }
  `,
  styles: `
    :host { display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px; font-size: 11px; }
    /* What changes goes under the title when there is no room beside it, so a job is not cut short for it. */
    h3 { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 1px 5px; color: var(--swan-quiet); font-size: 11px; font-weight: 400; white-space: nowrap; }
    .title { display: flex; gap: 5px; min-width: 0; max-width: 100%; }
    strong { flex: none; color: var(--swan-text); font-weight: 600; }
    .name { flex: none; color: var(--swan-accent); font-weight: 500; }
    .cut { min-width: 0; overflow: hidden; color: var(--swan-quiet); text-overflow: ellipsis; white-space: nowrap; }
    .flow { display: flex; flex-wrap: wrap; gap: 3px; min-width: 0; }
    .line { display: flex; align-items: center; gap: 6px; min-width: 0; }
    .line swan-marker-key { flex: 0 1 auto; }
    .person { display: grid; grid-template-columns: minmax(0, 1fr); gap: 3px; padding: 5px; border-radius: 4px; background: var(--swan-panel); }
    .person.bare { padding: 0; background: none; }
    .who { flex: 0 0 auto; max-width: 100%; overflow: hidden; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
  `,
})
export class MarkerGroupComponent {
  readonly group = input.required<MarkerGroup>();
  readonly lookalikes = input.required<readonly Lookalike[]>();

  /** The boss, or you: one card, so the group's title is its title too. */
  protected readonly isOneCard = computed(() => this.group().cards.length === 1 && ['boss', 'you'].includes(this.group().kind));
  /** Said once in the header when it is true of everybody. */
  private readonly allChange = computed(() => this.group().cards.every(card => card.naming?.kind === 'changes'));
  protected readonly header = computed(() => {
    const only = this.isOneCard() ? this.group().cards[0] : null;
    return {
      name: only?.naming?.kind === 'fixed' ? only.naming.name : '',
      role: only?.role && only.role !== this.group().title ? only.role : '',
      changes: this.allChange() ? only ? 'changes every chat' : 'names change every chat' : '',
    };
  });
  protected readonly grid = computed(() => {
    const { kind, cards } = this.group();
    return kind === 'usernames' ? gridKeys(cards, this.lookalikes()) : kind === 'channels' || kind === 'posts' ? gridKeys(cards, []) : null;
  });

  /** What the header has said already is left out here. */
  protected aboutOf(card: MarkerCard): string {
    return [this.isOneCard() || this.allChange() ? '' : namingText(card.naming), card.role ?? ''].filter(Boolean).join(', ');
  }
}
