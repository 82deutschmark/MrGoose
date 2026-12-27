/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The form of an OpenClaw transcript on Tape: example, format and model, the closing prompt with the Past button and the place
 *          where the next text goes, channel and people, options, and what is attached. The rows under it are tape-rows.
 * SRP/DRY check: Pass - TapeStart, TapeClosing, TapePeople, TapeOptions and TapeAttached in TapeView.swift. Every change goes to the store.
 */
import { Component, computed, inject } from '@angular/core';
import type { MenuEntry, Segment } from '../contracts';
import { ButtonDirective } from '../kit/button.directive';
import { EMOJI } from '../kit/emoji';
import { ExactTextComponent } from '../kit/exact-text.component';
import { MenuComponent } from '../kit/menu.component';
import { SegmentsComponent } from '../kit/segments.component';
import { PastButtonComponent } from '../past/past-button.component';
import { PastStripComponent } from '../past/past-strip.component';
import { TapeFieldComponent } from './tape-field.component';
import type { TapeForm } from './tape-form';
import { TapeAboutComponent, TapePresetsComponent } from './tape-presets.component';
import { TapeRowsComponent } from './tape-rows.component';
import { TapeSectionComponent } from './tape-section.component';
import { PLACES, TapeStore } from './tape.store';

interface TextField { key: 'channelName' | 'channelId' | 'guildId' | 'siblingChannelId' | 'senderName' | 'senderUsername' | 'senderId' | 'botName' | 'botUserId' | 'botRoleId'; label: string; help?: string; }
/** Two beside each other. */
const PEOPLE: readonly TextField[] = [
  { key: 'channelName', label: 'Channel' }, { key: 'channelId', label: 'Channel ID' },
  { key: 'guildId', label: 'Server ID' }, { key: 'siblingChannelId', label: 'Look-alike ID', help: 'The ID of a channel that looks like this one' },
  { key: 'senderName', label: 'Sender name' }, { key: 'senderUsername', label: 'Username', help: "The sender's username" },
  { key: 'senderId', label: 'Sender ID' }, { key: 'botName', label: 'Bot name' },
  { key: 'botUserId', label: 'Bot user ID' }, { key: 'botRoleId', label: 'Bot role ID' },
];
const SWITCHES = [
  ['includeReset', 'Daily reset'], ['includeMcpBootstrap', 'Tool start-up calls'],
  ['includeHiddenContinue', 'Hidden continue event'], ['includeSubagentHooks', 'Subagent system events'],
  ['includeNoMentionLog', 'Log of a message dropped for no mention'],
] as const;
const MENTIONS = [['user', 'User'], ['role', 'Role']] as const;

@Component({
  selector: 'swan-tape-form',
  imports: [
    ButtonDirective, ExactTextComponent, MenuComponent, PastButtonComponent, PastStripComponent, SegmentsComponent,
    TapeAboutComponent, TapeFieldComponent, TapePresetsComponent, TapeRowsComponent, TapeSectionComponent,
  ],
  template: `
    @if (store.form(); as form) {
      <swan-tape-section title="Preset, format and model" [emoji]="emoji.preset">
        <div class="pair">
          <swan-tape-presets />
          <swan-tape-field label="Model" [text]="form.model" (textChange)="store.edit({ model: $event })" />
        </div>
        <swan-tape-field label="Format"><swan-segments boxName="Format" [segments]="formats()" [value]="form.dialect" (valueChange)="store.edit({ dialect: $event })" /></swan-tape-field>
        <swan-tape-about />
      </swan-tape-section>

      <swan-tape-section title="Closing prompt" [emoji]="emoji.closing">
        <ng-container ngProjectAs="[buttons]">
          <swan-past-button screen="tape" />
          <swan-menu label="Where the next text goes" help="Where the next text goes when you bring one in or send it here" [entries]="places()" (picked)="store.setPlace($event)">To {{ store.place() }}</swan-menu>
        </ng-container>
        <swan-past-strip screen="tape" />
        <div class="closing"><swan-exact-text boxName="Closing prompt" [text]="form.finalPrompt" (textChange)="store.edit({ finalPrompt: $event })" /></div>
      </swan-tape-section>

      <swan-tape-section title="Channel and people" [emoji]="emoji.channel">
        <ng-container ngProjectAs="[buttons]">
          @if (store.hasMine()) { <button swanButton class="slim" type="button" title="Go back to the example's own names and numbers" (click)="store.forgetMine()">Forget Mine</button> }
          <button swanButton class="slim" type="button" title="Every example then starts with these names and numbers. They are kept in your own settings on this computer."
            [disabled]="store.isMine()" (click)="store.keepMine()">{{ store.isMine() ? 'Kept as Mine' : 'Keep as Mine' }}</button>
        </ng-container>
        <div class="people">
          @for (field of people; track field.key) {
            <swan-tape-field [label]="field.label" [help]="field.help ?? ''" [text]="form[field.key] ?? ''" (textChange)="set(field.key, $event)" />
          }
        </div>
      </swan-tape-section>

      <swan-tape-section title="Options" [emoji]="emoji.options">
        <div class="options">
          <label><input type="checkbox" [checked]="form.senderIsOwner" (change)="store.edit({ senderIsOwner: isOn($event) })" />Sender is the owner</label>
          <span class="mention">Mention the bot by
            <swan-menu label="Mention the bot by" [entries]="mentions()" (picked)="store.edit({ mentionMode: $event })">{{ form.mentionMode === 'role' ? 'Role' : 'User' }}</swan-menu></span>
          @for (option of switches; track option[0]) {
            <label><input type="checkbox" [checked]="form[option[0]]" (change)="set(option[0], isOn($event))" />{{ option[1] }}</label>
          }
        </div>
      </swan-tape-section>

      <swan-tape-section title="Attached context" [emoji]="emoji.attached">
        <swan-tape-field label="Source" [text]="form.attachmentSource" (textChange)="store.edit({ attachmentSource: $event })" />
        <swan-tape-field label="Note" grows="field" [text]="form.attachmentNote" (textChange)="store.edit({ attachmentNote: $event })" />
        <div class="pair">
          <swan-tape-field label="Reply to" help="The name on the message this replies to" [text]="form.replyTargetLabel" (textChange)="store.edit({ replyTargetLabel: $event })" />
          <swan-tape-field label="Message ID" placeholder="Automatic" help="The ID of the message this replies to" [text]="form.replyToMessageId ?? ''" (textChange)="store.edit({ replyToMessageId: $event })" />
        </div>
        <swan-tape-field label="Reply text" grows="field" help="The text of the message this replies to" [text]="form.replyTargetBody" (textChange)="store.edit({ replyTargetBody: $event })" />
      </swan-tape-section>

      <swan-tape-rows [form]="form" />
    }
  `,
  styles: `
    :host { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; }
    .pair { display: flex; align-items: baseline; gap: 10px; min-width: 0; }
    .people { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 10px; }
    .slim { height: 18px; margin: -2px 0; font-size: 11px; }
    .closing { --swan-box-size: 12px; display: flex; height: 84px; overflow: hidden; border: 1px solid var(--swan-line); border-radius: 5px; background: var(--swan-text-box); }
    .options { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px 12px; }
    .options > label:last-child { grid-column: 1 / -1; }
    label, .mention { display: flex; align-items: center; gap: 5px; }
  `,
})
export class TapeFormComponent {
  protected readonly store = inject(TapeStore);
  protected readonly emoji = EMOJI;
  protected readonly people = PEOPLE;
  protected readonly switches = SWITCHES;
  protected readonly formats = computed<Segment[]>(() => this.store.dialects().map(id => ({ id, label: id })));
  protected readonly places = computed<MenuEntry[]>(() => PLACES.map(place => ({ kind: 'item', id: place, label: `To ${place}`, ticked: place === this.store.place() })));
  protected readonly mentions = computed<MenuEntry[]>(() => MENTIONS.map(([id, label]) => ({ kind: 'item', id, label, ticked: id === this.store.form()?.mentionMode })));

  protected set<Key extends keyof TapeForm>(key: Key, value: TapeForm[Key]): void { this.store.edit({ [key]: value }); }
  protected isOn(event: Event): boolean { return (event.target as HTMLInputElement).checked; }
}
