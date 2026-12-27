/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What to do with the picked scripts: Respell, Translate with a model of the operator's own or Stop, and, only while there
 *          is no model to ask at all, Google's button for the one lit language. Ctrl+Enter translates, Ctrl+. stops.
 *          Ported from ActionBar in ScriptsView.swift.
 * SRP/DRY check: Pass - buttons and their words. The numbers are translator-heat, the picked scripts picked-scripts, and the
 *          work is scripts.store.ts and script-translator.ts.
 */
import { Component, DestroyRef, computed, inject } from '@angular/core';
import type { MenuEntry } from '../contracts';
import { SWAN_DESK, SWAN_MODELS, SWAN_SHELL } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { IconComponent } from '../kit/icon.component';
import { MenuComponent } from '../kit/menu.component';
import { PickedScriptsComponent } from './picked-scripts.component';
import { modelId } from '../models/roles';
import { ScriptTranslator } from './script-translator';
import { ScriptsStore } from './scripts.store';
import { TranslatorHeatComponent } from './translator-heat.component';

const USUAL = 'usual';
const KEEPS_WORDS = 'Respelling is not translation: it keeps the words and changes the letters. ';
const WITH_MODEL = 'Translating is done by your own model and never by Google.';
const WITHOUT = 'To translate with your own model, pick a small fast one as Translator under Models. Until then Google can be asked, one language at a time.';

@Component({
  selector: 'swan-script-actions',
  imports: [ButtonDirective, IconComponent, MenuComponent, PickedScriptsComponent, TranslatorHeatComponent],
  template: `
    <div class="line">
      <button swanButton type="button" [disabled]="!store.respellable().length || !store.hasText()" (click)="store.respell()"
        title="The same words in another script's letters, done on this computer. The answers follow the text as you type.">{{ respellLabel() }}</button>
      @if (translator.running()) {
        <button swanButton type="button" title="Ctrl+." (click)="translator.stop()"><swan-icon name="stop" [size]="10" />Stop</button>
      } @else {
        <button swanButton look="prominent" type="button" [disabled]="!translator.canTranslate()" title="Ask your own model, one language after another. Ctrl+Enter" (click)="translate()">{{ translateLabel() }}</button>
      }
      <span>with</span>
      <swan-menu class="models" label="Translate with" [entries]="models()" [disabled]="translator.running()" (picked)="choose($event)"><span class="model">{{ chosen() }}</span></swan-menu>
      <swan-translator-heat [disabled]="translator.running()" />
      @if (!translator.hasModel()) {
        <button class="google" swanButton type="button" [disabled]="!translator.canAskGoogle()" [title]="googleHelp()" (click)="askGoogle()">{{ googleLabel() }}</button>
      }
    </div>
    <swan-picked-scripts />
    <p [title]="note()">{{ note() }}</p>
  `,
  styles: `
    :host { display: flex; flex: none; flex-direction: column; gap: 6px; min-width: 0; }
    .line { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; min-width: 0; }
    .models { flex: 0 1 auto; max-width: 240px; }
    .model { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
    .google { margin-left: auto; }
    p { overflow: hidden; color: var(--swan-quiet); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
  `,
})
export class ScriptActionsComponent {
  protected readonly store = inject(ScriptsStore);
  protected readonly translator = inject(ScriptTranslator);
  private readonly desk = inject(SWAN_DESK);

  protected readonly respellLabel = computed(() => { const count = this.store.respellable().length; return count > 1 ? `Respell in ${count} Scripts` : 'Respell'; });
  protected readonly translateLabel = computed(() => { const count = this.store.translatable().length; return count > 1 ? `Translate into ${count} Languages` : 'Translate'; });
  protected readonly note = computed(() => KEEPS_WORDS + (this.translator.hasModel() ? WITH_MODEL : WITHOUT));

  // ── The model menu ──

  protected readonly models = computed<MenuEntry[]>(() => {
    const service = this.translator.service();
    const own = this.translator.choices().map(choice => ({ id: modelId(choice), label: `${choice.name} (${choice.source})` }));
    const usual = this.translator.usualModel();
    const all = [{ id: USUAL, label: usual ? `${usual.isTranslator ? 'Translator' : 'Main Model'}, ${usual.model.name}` : 'Translator' }, ...own,
      ...(service && !own.some(one => one.id === service) ? [{ id: service, label: 'Model not available' }] : [])];
    return all.map(one => ({ kind: 'item', ...one, ticked: one.id === (service || USUAL) }));
  });
  protected readonly chosen = computed(() => this.models().flatMap(one => (one.kind === 'item' && one.ticked ? [one.label] : []))[0] ?? '');
  protected choose(id: string): void { this.translator.choose(id === USUAL ? '' : id); }

  // ── Google ──

  protected readonly googleLabel = computed(() => {
    if (this.translator.restsUntil() !== null) return 'Google Is Resting';
    const lit = this.store.lit();
    return lit ? `Ask Google for ${lit.language.label}` : 'Ask Google';
  });
  protected readonly googleHelp = computed(() => {
    const until = this.translator.restsUntil();
    return until === null ? 'Sends this text to Google Translate, for this one language.'
      : `Google refused. It can be asked again after ${new Date(until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`;
  });

  constructor() {
    const models = inject(SWAN_MODELS);
    if (!models.choices().length) void models.refresh();
    inject(DestroyRef).onDestroy(inject(SWAN_SHELL).keys([
      { key: 'enter', ctrl: true, shift: false, alt: false, inText: true, run: () => this.translate() },
      { key: '.', ctrl: true, shift: false, alt: false, inText: true, run: () => this.translator.stop() },
    ]));
  }

  protected translate(): void { void this.translator.translate(this.desk.origin('scripts')); }
  protected askGoogle(): void { void this.translator.askGoogle(this.desk.origin('scripts')); }
}
