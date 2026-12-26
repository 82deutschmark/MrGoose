/*
 * Author: Claude Opus 5.6
 * Date: 26-Dec-2026
 * PURPOSE: The Tape screen: made-up agent transcripts from a form. A preset fills the form, every change rebuilds the
 *          result after a short pause, and a text sent from another tool becomes the closing message. The form, the
 *          preset and a person's own names are remembered on this computer. Building and checking is the DASH engine's.
 * SRP/DRY check: Pass - the form and its state; config changes are in tape-config.ts, the result in tape-result.component.ts.
 */
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { SelectComponent } from '../select.component';
import { ConfirmService } from '../ui/dialog.component';
import { SegComponent } from '../ui/seg.component';
import { DashEngine, TapeConfig, TapeHistory, TapePreset, TapeResult, TapeStep } from './dash-engine';
import { TapeMine, follow, inputProblem, mineOf, moved, newHistory, newStep, sameMine, withFreshNumbers, withMine } from './tape-config';
import { TapeResultComponent } from './tape-result.component';
import { ToolTextStore, remembered } from './tool-text.store';

type TextKey = 'channelName' | 'channelId' | 'guildId' | 'siblingChannelId' | 'senderName' | 'senderUsername' | 'senderId'
  | 'botName' | 'botUserId' | 'botRoleId';
type SwitchKey = 'senderIsOwner' | 'includeReset' | 'includeMcpBootstrap' | 'includeHiddenContinue' | 'includeSubagentHooks' | 'includeNoMentionLog';
type ListKey = 'history' | 'toolSteps';

const BUILD_PAUSE = 150;
const DIALECT_LABELS: Record<string, string> = { api: 'Messages API', hybrid: 'Hybrid', claude: 'Claude Code', openclaw: 'OpenClaw' };

@Component({
  selector: 'mg-tape',
  imports: [SelectComponent, SegComponent, TapeResultComponent],
  styleUrl: './tape.page.css',
  template: `
    <div class="fillpage">
      <div class="head"><h1>Tape</h1></div>
      @if (engine.problem()) {
        <div class="row"><span class="wrong" role="alert">{{ engine.problem() }}</span><button class="btn" type="button" (click)="start()">Try again</button></div>
      }
      @if (config(); as form) {
        <div class="start">
          <label class="f preset"><span>Preset</span>
            <mg-select variant="field" [options]="presetOptions()" [value]="presetId()" (valueChange)="choose($event)" ariaLabel="Preset" /></label>
          <div class="f"><span>Format</span>
            <mg-seg [options]="dialectOptions()" [value]="form.dialect" (valueChange)="set('dialect', $event)" ariaLabel="Format" /></div>
          <button class="btn" type="button" (click)="newNumbers()" [disabled]="!ready()" title="Make up fresh channel, server and user numbers">New numbers</button>
          <button class="btn" type="button" (click)="reset()" [disabled]="!ready()" title="Back to the preset">Reset</button>
        </div>
        @if (preset()?.description; as about) { <p class="about">{{ about }}</p> }

        <div class="workspace">
          <div class="pane scroll form">
            <details open>
              <summary>Channel and people</summary>
              <div class="body">
                <div class="pairs">
                  @for (field of peopleFields; track field.key) {
                    <label class="f" [title]="field.hint ?? ''"><span>{{ field.label }}</span>
                      <input class="input" spellcheck="false" autocomplete="off" [value]="form[field.key] ?? ''" (input)="set(field.key, textOf($event))" /></label>
                  }
                </div>
                <div class="row">
                  <button class="btn" type="button" (click)="keepMine()" [disabled]="isMine()"
                    title="Every preset then starts with these names and numbers. They stay on this computer.">{{ isMine() ? 'Kept as Mine' : 'Keep as Mine' }}</button>
                  @if (mine()) {
                    <button class="btn ghost" type="button" (click)="forgetMine()" [disabled]="!ready()" title="Go back to the preset's own names and numbers">Forget Mine</button>
                  }
                </div>
              </div>
            </details>

            <details>
              <summary>Options</summary>
              <div class="body">
                <div class="pairs">
                  <label class="f"><span>Model</span>
                    <input class="input" spellcheck="false" autocomplete="off" [value]="form.model" (input)="set('model', textOf($event))" /></label>
                  <label class="f"><span>Effort</span>
                    <mg-select variant="field" [options]="effortOptions()" [value]="form.effort" (valueChange)="set('effort', $event)" ariaLabel="Effort" /></label>
                  <label class="f"><span>Mention the bot by</span>
                    <mg-select variant="field" [options]="mentionOptions" [value]="form.mentionMode" (valueChange)="set('mentionMode', $event)" ariaLabel="Mention the bot by" /></label>
                </div>
                <div class="pairs">
                  @for (option of switches; track option.key) {
                    <label class="check"><input type="checkbox" [checked]="form[option.key]" (change)="set(option.key, checkedOf($event))" />{{ option.label }}</label>
                  }
                </div>
              </div>
            </details>

            <details>
              <summary>Reply and attachment</summary>
              <div class="body">
                <div class="pairs">
                  <label class="f"><span>Reply to</span>
                    <input class="input" spellcheck="false" autocomplete="off" title="The name on the message this replies to" [value]="form.replyTargetLabel" (input)="set('replyTargetLabel', textOf($event))" /></label>
                  <label class="f"><span>Message ID</span>
                    <input class="input" spellcheck="false" autocomplete="off" placeholder="Automatic" [value]="form.replyToMessageId ?? ''" (input)="set('replyToMessageId', textOf($event))" /></label>
                </div>
                <label class="f"><span>Text of the message this replies to</span>
                  <textarea class="textarea" spellcheck="false" [value]="form.replyTargetBody" (input)="set('replyTargetBody', textOf($event))"></textarea></label>
                <label class="f"><span>Attachment name</span>
                  <input class="input" spellcheck="false" autocomplete="off" [value]="form.attachmentSource" (input)="set('attachmentSource', textOf($event))" /></label>
                <label class="f"><span>Attachment note</span>
                  <textarea class="textarea" spellcheck="false" [value]="form.attachmentNote" (input)="set('attachmentNote', textOf($event))"></textarea></label>
              </div>
            </details>

            <details>
              <summary>Channel history <span class="muted">{{ form.history.length }}</span></summary>
              <div class="body">
                @for (entry of form.history; track $index; let index = $index, first = $first, last = $last) {
                  <div class="entry">
                    <div class="entry-head">
                      <span>Message {{ index + 1 }}</span>
                      <button class="ib" type="button" (click)="move('history', index, -1)" [disabled]="first" title="Move up" aria-label="Move up"><svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg></button>
                      <button class="ib" type="button" (click)="move('history', index, 1)" [disabled]="last" title="Move down" aria-label="Move down"><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>
                      <button class="ib" type="button" (click)="remove('history', index)" title="Remove" aria-label="Remove"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
                    </div>
                    <div class="pairs">
                      <label class="f"><span>Name</span><input class="input" spellcheck="false" [value]="entry.displayName" (input)="editHistory(index, { displayName: textOf($event) })" /></label>
                      <label class="f"><span>Username</span><input class="input" spellcheck="false" [value]="entry.username" (input)="editHistory(index, { username: textOf($event) })" /></label>
                    </div>
                    <label class="f"><span>Message</span><textarea class="textarea" spellcheck="false" [value]="entry.body" (input)="editHistory(index, { body: textOf($event) })"></textarea></label>
                    <label class="f minutes"><span>Minutes ago</span><input class="input" type="number" min="1" [value]="entry.minutesAgo" (change)="editMinutes(index, $event)" /></label>
                  </div>
                }
                <div><button class="btn" type="button" (click)="addHistory()">Add message</button></div>
              </div>
            </details>

            <details>
              <summary>Tool steps <span class="muted">{{ form.toolSteps.length }}</span>
                @if (wrongInputs(); as wrong) { <span class="wrong">{{ wrong }} with a problem</span> }</summary>
              <div class="body">
                @for (step of form.toolSteps; track $index; let index = $index, first = $first, last = $last) {
                  <div class="entry">
                    <div class="entry-head">
                      <span>Step {{ index + 1 }}</span>
                      <label class="check"><input type="checkbox" [checked]="!!step.isError" (change)="editStep(index, { isError: checkedOf($event) })" />Is an error</label>
                      <button class="ib" type="button" (click)="move('toolSteps', index, -1)" [disabled]="first" title="Move up" aria-label="Move up"><svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg></button>
                      <button class="ib" type="button" (click)="move('toolSteps', index, 1)" [disabled]="last" title="Move down" aria-label="Move down"><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>
                      <button class="ib" type="button" (click)="remove('toolSteps', index)" [disabled]="first && last" [title]="first && last ? 'A transcript needs at least one step' : 'Remove'" aria-label="Remove"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
                    </div>
                    <label class="f"><span>Tool name</span><input class="input" spellcheck="false" [value]="step.name" (input)="editStep(index, { name: textOf($event) })" /></label>
                    <label class="f"><span>Input (JSON)</span>
                      <textarea class="textarea" spellcheck="false" [class.wrong-input]="inputProblems()[index]" [attr.aria-invalid]="!!inputProblems()[index]" [value]="step.inputJson" (input)="editStep(index, { inputJson: textOf($event) })"></textarea></label>
                    @if (inputProblems()[index]; as wrong) { <p class="wrong">{{ wrong }}</p> }
                    <label class="f"><span>Result</span><textarea class="textarea" spellcheck="false" [value]="step.resultText" (input)="editStep(index, { resultText: textOf($event) })"></textarea></label>
                    <label class="f"><span>Thinking before the call</span><textarea class="textarea" spellcheck="false" [value]="step.thinking ?? ''" (input)="editStep(index, { thinking: textOf($event) })"></textarea></label>
                    <label class="f"><span>What the agent says</span><textarea class="textarea" spellcheck="false" [value]="step.assistantText ?? ''" (input)="editStep(index, { assistantText: textOf($event) })"></textarea></label>
                  </div>
                }
                <div><button class="btn" type="button" (click)="addStep()">Add step</button></div>
              </div>
            </details>

            <details [open]="closingOpen()" (toggle)="closingOpen.set($any($event.target).open)">
              <summary>Closing message</summary>
              <div class="body">
                <textarea class="textarea closing" spellcheck="false" aria-label="Closing message" [value]="form.finalPrompt" (input)="set('finalPrompt', textOf($event))"></textarea>
              </div>
            </details>
          </div>

          <div class="pane output"><mg-tape-result [result]="result()" [problem]="problem()" /></div>
        </div>
      } @else if (!engine.problem()) {
        <p class="muted">Loading the presets…</p>
      }
    </div>
  `,
})
export class TapePage {
  readonly engine = inject(DashEngine);
  private store = inject(ToolTextStore);
  private confirm = inject(ConfirmService);

  readonly config = remembered<TapeConfig | null>('tape.config', null);
  readonly presetId = remembered('tape.preset', '');
  readonly mine = remembered<TapeMine | null>('tape.mine', null);

  readonly presets = signal<TapePreset[]>([]);
  private readonly dialects = signal<string[]>([]);
  readonly ready = computed(() => this.presets().length > 0);
  readonly result = signal<TapeResult | null>(null);
  readonly problem = signal('');
  readonly closingOpen = signal(true);
  /** How long the last build took, so a very long transcript is not rebuilt at every key. */
  private buildCost = 0;

  readonly peopleFields: { key: TextKey; label: string; hint?: string }[] = [
    { key: 'channelName', label: 'Channel' }, { key: 'channelId', label: 'Channel ID' },
    { key: 'guildId', label: 'Server ID' }, { key: 'siblingChannelId', label: 'Look-alike channel ID', hint: 'The ID of a channel that looks like this one' },
    { key: 'senderName', label: 'Sender name' }, { key: 'senderUsername', label: 'Sender username' },
    { key: 'senderId', label: 'Sender ID' }, { key: 'botName', label: 'Bot name' },
    { key: 'botUserId', label: 'Bot user ID' }, { key: 'botRoleId', label: 'Bot role ID' },
  ];
  readonly switches: { key: SwitchKey; label: string }[] = [
    { key: 'senderIsOwner', label: 'Sender is the owner' }, { key: 'includeReset', label: 'Daily reset' },
    { key: 'includeMcpBootstrap', label: 'Tool start-up calls' }, { key: 'includeHiddenContinue', label: 'Hidden continue event' },
    { key: 'includeSubagentHooks', label: 'Subagent system events' }, { key: 'includeNoMentionLog', label: 'Log of a message dropped for no mention' },
  ];
  readonly mentionOptions = [{ value: 'user', label: 'User' }, { value: 'role', label: 'Role' }];

  readonly preset = computed(() => this.presets().find(preset => preset.id === this.presetId()));
  readonly presetOptions = computed(() => this.presets().map(preset => ({ value: preset.id, label: preset.label })));
  readonly dialectOptions = computed(() => this.dialects().map(dialect => ({ value: dialect, label: DIALECT_LABELS[dialect] ?? dialect })));
  /** The engine writes any effort as it is, so one that is not in the usual list is offered too. */
  readonly effortOptions = computed(() => [...new Set(['low', 'medium', 'high', 'xhigh', 'max', this.config()?.effort ?? 'high'])]
    .map(effort => ({ value: effort, label: effort })));
  readonly inputProblems = computed(() => (this.config()?.toolSteps ?? []).map(step => inputProblem(step.inputJson)));
  readonly wrongInputs = computed(() => this.inputProblems().filter(Boolean).length);
  readonly isMine = computed(() => {
    const config = this.config(), mine = this.mine();
    return !!config && !!mine && sameMine(mineOf(config), mine);
  });
  private readonly hasConfig = computed(() => this.config() != null);

  constructor() {
    effect(onCleanup => {
      const config = this.config();
      if (!config || !this.ready()) return;
      const timer = setTimeout(() => this.build(config), Math.max(BUILD_PAUSE, Math.min(1500, this.buildCost * 3)));
      onCleanup(() => clearTimeout(timer));
    });
    // A text sent here from another tool. It waits in the store until there is a form to put it in.
    effect(() => {
      const text = this.store.tape();
      if (text == null || !this.hasConfig() || !this.ready()) return;
      untracked(() => { this.store.tape.set(null); void this.takeClosing(text); });
    });
    void this.start();
  }

  async start() {
    await this.engine.load();
    const catalog = this.engine.tapeCatalog();
    if (!catalog.presets.length) return;
    this.dialects.set(catalog.dialects);
    this.presets.set(catalog.presets);
    if (!this.preset()) this.presetId.set(catalog.presets[0].id);
    if (!this.config()) this.reset();
  }

  /** The closing message from another tool. Asks first when somebody wrote their own; the example's own text is replaced freely. */
  private async takeClosing(text: string) {
    const now = this.config()?.finalPrompt ?? '';
    this.closingOpen.set(true);
    if (now.trim() && now !== text && now !== this.example(this.mine())?.finalPrompt && !await this.confirm.ask({
      title: 'Replace the closing message?', message: 'Tape already has a closing message of yours. The text you sent takes its place.', detail: 'The old text cannot be brought back.', confirmText: 'Replace', danger: true,
    })) return;
    this.set('finalPrompt', text);
  }

  choose(id: string) { this.presetId.set(id); this.reset(); }
  reset() { const example = this.example(this.mine()); if (example) this.config.set(example); }
  newNumbers() { this.config.update(config => config && withFreshNumbers(config, this.engine.tapeNewIds(config))); }

  keepMine() { const config = this.config(); if (config) this.changeMine(mineOf(config)); }
  forgetMine() {
    this.changeMine(null);
    const example = this.example(null);
    if (example) this.config.update(config => config && { ...config, ...mineOf(example) });
  }

  set<Key extends keyof TapeConfig>(key: Key, value: TapeConfig[Key]) { this.config.update(config => config && { ...config, [key]: value }); }
  editHistory(index: number, change: Partial<TapeHistory>) {
    this.config.update(config => config && { ...config, history: config.history.map((entry, place) => place === index ? { ...entry, ...change } : entry) });
  }
  editStep(index: number, change: Partial<TapeStep>) {
    this.config.update(config => config && { ...config, toolSteps: config.toolSteps.map((step, place) => place === index ? { ...step, ...change } : step) });
  }
  editMinutes(index: number, event: Event) {
    const box = event.target as HTMLInputElement;
    const minutesAgo = Math.max(1, Number(box.value) || 1);
    box.value = String(minutesAgo);   // the binding does not write again when the number stays the same
    this.editHistory(index, { minutesAgo });
  }
  addHistory() { this.config.update(config => config && { ...config, history: [...config.history, newHistory()] }); }
  addStep() { this.config.update(config => config && { ...config, toolSteps: [...config.toolSteps, newStep(config.dialect)] }); }
  move(list: ListKey, index: number, by: number) {
    this.config.update(config => config && (list === 'history'
      ? { ...config, history: moved(config.history, index, by) } : { ...config, toolSteps: moved(config.toolSteps, index, by) }));
  }
  remove(list: ListKey, index: number) {
    this.config.update(config => config && { ...config, [list]: (config[list] as unknown[]).filter((_, place) => place !== index) });
  }

  textOf(event: Event): string { return (event.target as HTMLInputElement | HTMLTextAreaElement).value; }
  checkedOf(event: Event): boolean { return (event.target as HTMLInputElement).checked; }

  /** The chosen preset, with somebody's own names and numbers in it when they kept some. */
  private example(mine: TapeMine | null): TapeConfig | undefined {
    const config = this.preset()?.config;
    return config && mine ? withMine(config, mine) : config;
  }
  /** What has not been touched in the form follows the preset to its new names and numbers. */
  private changeMine(mine: TapeMine | null) {
    const before = this.example(this.mine()), after = this.example(mine);
    this.mine.set(mine);
    if (before && after) this.config.update(config => config && follow(config, before, after));
  }
  private build(config: TapeConfig) {
    const began = performance.now();
    try { this.result.set(this.engine.tapeBuild(config)); this.problem.set(''); }
    catch (error) { this.problem.set(error instanceof Error ? error.message : 'The transcript could not be built.'); }
    this.buildCost = performance.now() - began;
  }
}
