/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The drawer "Ask a Model" under the Arena's Write boxes: ask the main model about the brief, the text being written or the last
 *          result, and put an answer in the box that was used last. The newest answer is on top. The Arena sees none of it.
 * SRP/DRY check: Pass - DrawerView in ArenaDrawer.swift. The edge and the height are arena-write.component.ts, the rest is drawer.store.ts.
 */
import { Component, computed, inject, input } from '@angular/core';
import type { SwanTabId } from '../contracts';
import { SWAN_ARENA } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { GrowingTextComponent } from '../kit/growing-text.component';
import { IconComponent } from '../kit/icon.component';
import { PaneHeaderComponent } from '../kit/pane-header.component';
import { ModelsStore } from '../models/models.store';
import { ChatStore } from './chat.store';
import { CopyButtonComponent } from './copy-button.component';
import { DrawerAnswerComponent } from './drawer-answer.component';
import { DrawerStore } from './drawer.store';

@Component({
  selector: 'swan-arena-drawer',
  imports: [ButtonDirective, CopyButtonComponent, DrawerAnswerComponent, GrowingTextComponent, IconComponent, PaneHeaderComponent],
  template: `
    <div class="whole">
      <swan-pane-header emoji="🧠" title="Model" [detail]="asked()?.name ?? 'none picked yet'">
        <button swanButton type="button" title="Begin a new chat for this scenario. The old one stays under Chat." [disabled]="!talk()" (click)="drawer.startOver(shown())">Start Over</button>
        <button swanButton look="plain" type="button" aria-label="Close" title="Close the drawer" (click)="arena.toggleDrawer()"><swan-icon name="cross" [size]="10" /></button>
      </swan-pane-header>
      <div class="answers">
        @if (unanswered(); as question) { <div class="unanswered"><div class="line"><b>No answer came to this</b><swan-copy-button [text]="question" /></div><div class="question">{{ question }}</div></div> }
        @for (one of answers(); track one.message.id) { <swan-drawer-answer [tab]="shown()" [answer]="one.message" [number]="one.number" [waiting]="isMine() && $first ? waiting() : null" /> }
        @empty { @if (!unanswered()) { <p>{{ isMine() ? waiting() : 'Tick what the model should see, then ask. Answers can go straight into the box you were last in.' }}</p> } }
      </div>
      <form (submit)="ask($event)">
        <div class="ticks">
          <label title="The goal, the rules and the places to write"><input #brief type="checkbox" [checked]="drawer.sendsBrief(shown())" (change)="drawer.tickBrief(shown(), brief.checked)" /> Brief</label>
          <label [title]="box() ? 'The text for ' + box() : 'Click in a box above first'"><input #text type="checkbox" [checked]="ticks().text" [disabled]="!box()" (change)="drawer.change(shown(), { text: text.checked })" /> This Text</label>
          <label title="Your newest attempt at this scenario, with the judge's notes"><input #result type="checkbox" [checked]="ticks().result" [disabled]="!drawer.hasResult(shown())" (change)="drawer.change(shown(), { result: result.checked })" /> Last Result</label>
        </div>
        <div class="line">
          <swan-growing-text boxName="your question" font="plain" placeholder="Ask your model" [least]="22" [most]="76" [singleLine]="true" [text]="ticks().message" (textChange)="drawer.change(shown(), { message: $event })" (enter)="ask()" />
          @if (isMine()) { <button swanButton type="button" (click)="chat.stop(talk()!.id)">Stop</button> } @else { <button swanButton type="submit" [disabled]="!canAsk()">Ask</button> }
        </div>
        @if (reason(); as words) { <span class="quiet">{{ words }}</span> } @else if (!isMine() && talk() && chat.problem()) { <span class="problem" [title]="chat.problem()">{{ chat.problem() }}</span> }
      </form>
    </div>
  `,
  styles: `
    :host { display: block; min-width: 0; background: var(--swan-ground); }
    .whole { --swan-box-size: 12px; --swan-box-pad: 3px; display: flex; flex-direction: column; height: 100%; }
    swan-pane-header { flex: none; border-bottom: 1px solid var(--swan-line); }
    .answers { display: flex; flex: 1; flex-direction: column; gap: 6px; min-height: 0; padding: 8px; overflow: auto; }
    .answers > * { flex: none; }
    p { margin: 0; padding: 4px; color: var(--swan-quiet); }
    .unanswered { padding: 8px; border: 1px solid var(--swan-line); border-radius: 5px; background: var(--swan-panel); }
    .question { white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; }
    form { display: flex; flex: none; flex-direction: column; gap: 6px; padding: 8px; border-top: 1px solid var(--swan-line); }
    .ticks { display: flex; flex-wrap: wrap; gap: 2px 10px; }
    label { display: inline-flex; align-items: center; gap: 4px; }
    .line { display: flex; align-items: flex-end; justify-content: space-between; gap: 6px; }
    swan-growing-text { flex: 1; min-width: 0; }
    .quiet { color: var(--swan-quiet); font-size: 11px; }
    .problem { display: -webkit-box; overflow: hidden; color: var(--swan-problem); font-size: 11px; white-space: pre-line; user-select: text; -webkit-box-orient: vertical; -webkit-line-clamp: 3; }
  `,
})
export class ArenaDrawerComponent {
  readonly tab = input.required<SwanTabId>();
  protected readonly arena = inject(SWAN_ARENA);
  protected readonly chat = inject(ChatStore);
  protected readonly drawer = inject(DrawerStore);
  private readonly models = inject(ModelsStore);

  protected readonly shown = computed(() => this.arena.tabs().find(tab => tab.id === this.tab()) ?? this.arena.front());
  protected readonly ticks = computed(() => this.drawer.of(this.shown()));
  protected readonly talk = computed(() => this.drawer.chatOf(this.shown()));
  protected readonly asked = computed(() => this.models.main() ?? this.models.fallback() ?? this.talk()?.model ?? null);
  protected readonly isMine = computed(() => { const talk = this.talk(); return !!talk && this.chat.busy() === talk.id; });
  protected readonly answers = computed(() => (this.talk()?.messages ?? []).filter(message => message.role === 'assistant').map((message, index) => ({ message, number: index + 1 })).reverse());
  protected readonly box = computed(() => { const tab = this.shown(), box = tab.currentBox(); return box === null ? '' : tab.nameOf(box); });
  protected readonly waiting = computed(() => { const loading = this.chat.loading(); return loading ? `Loading ${loading.name} on ${loading.source}. A big model can take minutes.` : 'Waiting for the first words…'; });

  /** A question that got no answer, for example because the model's machine is off. */
  protected readonly unanswered = computed(() => {
    const talk = this.talk(), last = talk?.messages.at(-1), { asked } = this.ticks();
    if (!talk || this.isMine() || last?.role !== 'user') return null;
    return asked?.chat === talk.id ? asked.question : last.text;
  });
  protected readonly reason = computed(() => {
    if (!this.asked()) return 'Pick a main model at the foot of the sidebar first.';
    return this.chat.busy() !== null && !this.isMine() ? 'Chat is answering something else. You can ask when it is done.' : null;
  });
  protected readonly canAsk = computed(() => !this.reason() && !this.isMine() && this.ticks().message.trim() !== '');

  protected ask(event?: Event): void {
    event?.preventDefault();
    if (this.canAsk()) this.drawer.ask(this.shown());
  }
}
