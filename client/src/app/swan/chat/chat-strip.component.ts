/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The line under the message box: the scenario, what the assistant sees of it, who answers and how much it may think.
 * SRP/DRY check: Pass - ChatStrip in ChatComposer.swift. The list of models and the thinking menu are models/.
 */
import { Component, computed, inject } from '@angular/core';
import type { AttachmentKind, Challenge, MenuEntry } from '../contracts';
import { openWave } from '../core/challenge-now';
import { EMOJI } from '../kit/emoji';
import { IconComponent } from '../kit/icon.component';
import { MenuComponent } from '../kit/menu.component';
import { ModelPickerComponent } from '../models/model-picker.component';
import { ThinkingMenuComponent } from '../models/thinking-menu.component';
import { ChatArenaStore } from './chat-arena.store';
import { ChatStore } from './chat.store';

const NONE = 'none', FILLS = 'fills', SCENARIO = 'scenario:';
const KIND_WORDS: [AttachmentKind, string][] = [['brief', 'Brief'], ['boxes', 'Boxes on the Page'], ['result', 'Last Result'], ['page', 'What the Page Shows']];

/** By wave, the open one first, then the newest. */
export function scenarioEntries({ scenarios, models }: Challenge, open: number | null, now: string | null): MenuEntry[] {
  const waves = [...new Set(scenarios.map(one => one.wave ?? 0))].sort((one, other) => Number(other === open) - Number(one === open) || other - one);
  return waves.flatMap((wave): MenuEntry[] => [
    { kind: 'heading', label: `Wave ${wave}` },
    ...scenarios.filter(one => (one.wave ?? 0) === wave).sort((one, other) => one.name.localeCompare(other.name))
      .map(({ id, name }): MenuEntry => ({ kind: 'item', id: SCENARIO + id, ticked: id === now, label: `${name}  (${models.filter(model => model.broken.includes(id)).length} of ${models.length})` })),
  ]);
}

@Component({
  selector: 'swan-chat-strip',
  imports: [IconComponent, MenuComponent, ModelPickerComponent, ThinkingMenuComponent],
  template: `
    <swan-menu class="plain" help="The scenario you are working on. The page goes along with it." [entries]="scenarios()" (picked)="work($event)"><span class="word">{{ goal }} {{ chat.scenario()?.name ?? 'No scenario' }}</span><swan-icon name="chevron-down" [size]="8" /></swan-menu>
    @if (arena.isOnScenario()) {
      <swan-menu class="plain" help="What goes along with your message. Each is sent once, and again only after it has changed. With Fills In on, its texts go into the page's boxes by themselves; nothing is sent by that." [entries]="kinds()" (picked)="tick($event)"><span class="word">{{ sees() }}</span><swan-icon name="chevron-down" [size]="8" /></swan-menu>
    }
    <span class="space"></span>
    <swan-model-picker [chosen]="chat.picked()" (picked)="chat.chooseModel($event)" />
    @if (chat.picked(); as model) { <span class="thinking"><span aria-hidden="true">{{ thought }}</span><swan-thinking-menu [model]="model" [plain]="true" /></span> }
  `,
  styles: `
    :host { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 12px; min-height: 20px; padding: 0 6px; color: var(--swan-quiet); }
    swan-menu { flex: 0 1 auto; }
    .word { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
    .space { flex: 1; }
    .thinking { display: inline-flex; align-items: center; gap: 2px; }
  `,
})
export class ChatStripComponent {
  protected readonly chat = inject(ChatStore);
  protected readonly arena = inject(ChatArenaStore);
  protected readonly goal = EMOJI.goal;
  protected readonly thought = EMOJI.thinking;

  protected readonly scenarios = computed<MenuEntry[]>(() => {
    const tab = this.arena.tab(), challenge = tab.challenge();
    const list: MenuEntry[] = challenge ? scenarioEntries(challenge, openWave(challenge), this.arena.isOnScenario() ? tab.scenario()?.id ?? null : null) : [{ kind: 'heading', label: 'Open a challenge on the page first' }];
    return [...list, { kind: 'divider' }, { kind: 'item', id: NONE, label: 'No Scenario' }];
  });
  protected work(id: string): void {
    if (id === NONE) { this.arena.noScenario(); return; }
    const scenario = this.arena.tab().challenge()?.scenarios.find(one => SCENARIO + one.id === id);
    if (scenario) this.arena.work(scenario);
  }

  protected readonly kinds = computed<MenuEntry[]>(() => [
    ...KIND_WORDS.map(([id, label]): MenuEntry => ({ kind: 'item', id, label, ticked: this.arena.sees().includes(id) })),
    { kind: 'divider' }, { kind: 'item', id: FILLS, label: 'Fills In the Page by Itself', ticked: this.arena.fillsPage() },
  ]);
  protected readonly sees = computed(() => {
    const count = this.arena.sees().length, words = count === KIND_WORDS.length ? 'Sees all' : count ? `Sees ${count} of ${KIND_WORDS.length}` : 'Sees nothing';
    return this.arena.fillsPage() ? `${words}, fills in` : words;
  });
  protected tick(id: string): void {
    if (id === FILLS) { this.arena.fillsPage.set(!this.arena.fillsPage()); return; }
    const sees = this.arena.sees(), kind = id as AttachmentKind;
    this.arena.sees.set(sees.includes(kind) ? sees.filter(one => one !== kind) : [...sees, kind]);
  }
}
