/*
 * Author: Claude Opus 5.6
 * Date: 26-Dec-2026
 * PURPOSE: The Tone screen: clean text in, the same text as one particular person would have typed it out. Pick a
 *          person, move a slider per habit, roll again for another version, and save your own people by name.
 * SRP/DRY check: Pass - the screen only; tone.ts decides the chain and the DASH engine runs it.
 */
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SelectComponent } from '../select.component';
import { DashEngine } from './dash-engine';
import { TextActionsComponent } from './text-actions.component';
import { ToolTextStore, remembered } from './tool-text.store';
import { HABITS, HabitId, LANGUAGES, NamedTone, PEOPLE, START, Tone, soundsLike, toneSteps } from './tone';

const LARGEST_ROLL = 999_999;

@Component({
  selector: 'mg-tone',
  imports: [FormsModule, SelectComponent, TextActionsComponent],
  template: `
    <section class="page" style="max-width:none">
      <header class="page-head">
        <h1>Tone</h1>
        <p class="sub">Makes clean text read as if one person typed it. Links, code and markers such as {{ markerExample }} stay as they are.</p>
      </header>
      @if (engine.problem()) { <div class="banner">{{ engine.problem() }}</div> }

      <div class="columns">
        <div class="card">
          <label class="label-mono" for="tone-text">Your text</label>
          <textarea id="tone-text" class="textarea box" [ngModel]="store.tone()" (ngModelChange)="store.tone.set($event)" placeholder="Type or paste a message"></textarea>
        </div>
        <div class="card">
          <div class="row spread">
            <span class="label-mono">Result</span>
            <span class="row" style="gap:6px">
              <mg-select ariaLabel="Language" [options]="languages" [value]="tone().language" (valueChange)="change({ language: $event })" />
              <label class="row dim" style="gap:6px">Roll <input class="input roll" type="number" min="0" [max]="largestRoll" [ngModel]="tone().roll" (ngModelChange)="setRoll($event)" /></label>
              <button class="btn" type="button" (click)="rollAgain()" title="Another version by the same person">Roll again</button>
            </span>
          </div>
          <div class="textarea box result" dir="auto" tabindex="0" aria-label="Result">{{ output() }}</div>
          @if (failure()) { <p class="failure">{{ failure() }}</p> }
          <mg-text-actions from="tone" [text]="output()" />
        </div>
      </div>

      <div class="card">
        <div class="row" style="gap:6px">
          @for (person of people; track person.name) {
            <button class="chip person" type="button" [class.lime]="sounds(person)" [attr.aria-pressed]="sounds(person)" (click)="pick(person)">{{ person.name }}</button>
          }
          @for (person of saved(); track person.name) {
            <button class="chip person" type="button" [class.lime]="sounds(person)" [attr.aria-pressed]="sounds(person)" (click)="pick(person)">{{ person.name }}</button>
            <button class="forget" type="button" (click)="forget(person)" [attr.aria-label]="'Forget ' + person.name" title="Forget this person">×</button>
          }
          <span class="grow"></span>
          <input class="input name" [ngModel]="name()" (ngModelChange)="name.set($event)" (keydown.enter)="save()" placeholder="Name these sliders" aria-label="Name for these sliders" />
          <button class="btn" type="button" (click)="save()" [disabled]="!name().trim()">Save</button>
          <button class="btn" type="button" (click)="change({ strengths: {}, fancy: 0 })">All to none</button>
        </div>
        <div class="habits">
          @for (habit of habits; track habit.id) {
            <label class="habit" [title]="habit.about">
              <span class="row spread"><b>{{ habit.name }}</b><i>{{ tone().strengths[habit.id] || 'none' }}</i></span>
              <input type="range" min="0" max="100" [value]="tone().strengths[habit.id] || 0" (input)="setHabit(habit.id, $any($event.target).valueAsNumber)" />
              <small>{{ habit.about }}</small>
            </label>
          }
          <label class="habit" [class.off]="!tone().strengths.emojis">
            <span class="row spread"><b>How fancy</b><i>{{ tone().fancy || 'none' }}</i></span>
            <input type="range" min="0" max="100" [value]="tone().fancy" [disabled]="!tone().strengths.emojis" (input)="change({ fancy: $any($event.target).valueAsNumber })" />
            <small>How many of the emojis are built ones: singers, dancers, mixed skin tones</small>
          </label>
        </div>
      </div>
    </section>
  `,
  styles: [`
    .columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(380px, 1fr)); gap: 12px; }
    .box { height: 260px; margin: 8px 0; }
    .result { overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; border: 1px solid var(--border-strong); border-radius: var(--radius); padding: 7px 10px; background: var(--bg); }
    .roll { width: 92px; min-height: 30px; padding: 3px 8px; }
    .person { padding: 5px 11px; }
    .name { width: 180px; }
    .failure { color: var(--red); font-size: var(--fs-sm2); margin-bottom: 8px; }
    .forget { border: 0; background: none; color: var(--text-mute); cursor: pointer; margin-left: -4px; }
    .forget:hover { color: var(--red); }
    .habits { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 16px 24px; margin-top: 18px; }
    .habit { display: block; }
    .habit b { font-weight: 500; }
    .habit i { font: 12px var(--mono); color: var(--text-dim); }
    .habit small { display: block; color: var(--text-mute); font-size: var(--fs-sm); line-height: 1.4; }
    .habit.off { opacity: .45; }
    input[type=range] { width: 100%; accent-color: var(--lime); }
  `],
})
export class TonePage {
  readonly engine = inject(DashEngine);
  readonly store = inject(ToolTextStore);
  readonly habits = HABITS;
  readonly people = PEOPLE;
  readonly languages = LANGUAGES;
  readonly largestRoll = LARGEST_ROLL;
  readonly markerExample = '{{org.name}}';

  readonly tone = remembered<Tone>('tone.sliders', START);
  readonly saved = remembered<NamedTone[]>('tone.people', []);
  readonly name = signal('');
  readonly output = signal('');
  readonly failure = signal('');
  private readonly ready = computed(() => this.engine.transforms().length > 0);

  constructor() {
    void this.engine.load();
    // a short pause while typing or dragging; a newer change replaces an older one
    effect(onCleanup => {
      const steps = toneSteps(this.tone()), text = this.store.tone();
      if (!this.ready()) return;
      const timer = setTimeout(() => {
        const run = this.engine.run(steps, text);
        this.output.set(run.output); this.failure.set(run.error?.message ?? '');
      }, 60);
      onCleanup(() => clearTimeout(timer));
    });
  }

  sounds(person: NamedTone) { return soundsLike(this.tone(), person); }
  change(part: Partial<Tone>) { this.tone.update(tone => ({ ...tone, ...part })); }
  setHabit(id: HabitId, strength: number) { this.change({ strengths: { ...this.tone().strengths, [id]: strength } }); }
  /** The person's habits only: the language and the roll belong to the text. */
  pick(person: NamedTone) { this.change({ strengths: { ...person.strengths }, fancy: person.fancy }); }
  setRoll(roll: number | null) { this.change({ roll: Math.min(LARGEST_ROLL, Math.max(0, Math.trunc(roll ?? 0))) }); }
  rollAgain() { this.setRoll(this.tone().roll >= LARGEST_ROLL ? 0 : this.tone().roll + 1); }

  /** Saves over an older person of the same name. */
  save() {
    const name = this.name().trim(); if (!name) return;
    const { strengths, fancy } = this.tone();
    this.saved.update(all => [...all.filter(person => person.name !== name), { name, strengths, fancy }].sort((a, b) => a.name.localeCompare(b.name)));
    this.name.set('');
  }
  forget(person: NamedTone) { this.saved.update(all => all.filter(other => other.name !== person.name)); }
}
