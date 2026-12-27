/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The model servers on the operator's own computers and what each has: looking at them, loading and unloading, adding, removing
 *          and keys, starting LM Studio here, and finding servers on the operator's Tailscale network. Own Tailscale computers
 *          are looked at once at launch, others only when asked. Ported from ModelsModel in ModelsView.swift.
 * SRP/DRY check: Pass - what is known about servers. Every request is made by electron/swan/models.cjs; who has which role is
 *          models.store.ts.
 */
import { Injectable, computed, inject, signal } from '@angular/core';
import type { Answer, ModelChoice, ModelServer, NetworkComputer, ServerModel, ServerState } from '../contracts';
import { SWAN_BRIDGE } from '../desk/tokens';
import { EMOJI } from '../kit/emoji';
import { isOnDisk } from './roles';

export type SeenState = ServerState | { state: 'checking' };
export interface ServerChoice { choice: ModelChoice; model: ServerModel; }

const CHECKING: SeenState = { state: 'checking' };

@Injectable({ providedIn: 'root' })
export class ServersStore {
  private readonly models = inject(SWAN_BRIDGE).models;

  readonly servers = signal<ModelServer[]>([]);
  /** False until the list was read once. */
  readonly isKnown = signal(false);
  private readonly states = signal<ReadonlyMap<string, SeenState>>(new Map());
  readonly computers = signal<NetworkComputer[]>([]);
  readonly networkProblem = signal<string | null>(null);
  /** Computers being looked at, by address, and how many servers the finished ones had. */
  readonly looking = signal<ReadonlySet<string>>(new Set());
  readonly found = signal<ReadonlyMap<string, number>>(new Map());
  /** Models being loaded or unloaded, by server and model. */
  readonly working = signal<ReadonlySet<string>>(new Set());
  readonly starting = signal(false);
  readonly refreshing = signal(false);
  readonly problem = signal<string | null>(null);

  private hasStarted = false;
  private reading: Promise<void> | null = null;

  /** Everything the servers have, loaded models first in each. */
  readonly all = computed<ServerChoice[]>(() => this.servers().flatMap(server => this.choicesOf(server)));

  stateOf(url: string): SeenState { return this.states().get(url) ?? CHECKING; }
  isOff(server: ModelServer): boolean { return this.stateOf(server.url).state === 'off'; }

  modelsOf(server: ModelServer): ServerModel[] {
    const now = this.stateOf(server.url);
    return now.state === 'on' ? [...now.models].sort((one, other) => Number(isOnDisk(one)) - Number(isOnDisk(other))) : [];
  }
  choicesOf(server: ModelServer): ServerChoice[] {
    return this.modelsOf(server).map(model => ({ choice: { route: { kind: 'server', url: server.url }, model: model.id, name: model.name, source: server.name }, model }));
  }

  emojiOf(server: ModelServer): string {
    if (server.from === 'here') return EMOJI.thisMac;
    const host = hostOf(server.url), parts = host.split('.').map(Number);
    const isOnTailscale = server.from === 'tailscale' || host.endsWith('.ts.net') || (parts.length === 4 && parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127)
      || this.computers().some(one => one.name.toLowerCase() === host);
    return isOnTailscale ? EMOJI.tailscale : EMOJI.byAddress;
  }

  // ── Looking ──

  /** Once per launch: what the servers have, and which servers the operator's own Tailscale computers have. */
  async start(): Promise<void> {
    if (this.hasStarted) return;
    this.hasStarted = true;
    await this.refresh();
    const mine = this.computers().filter(one => one.online);
    if (mine.length) await this.look(mine, false);
  }

  refresh(): Promise<void> {
    this.reading ??= this.readAll().finally(() => { this.reading = null; });
    return this.reading;
  }

  private async readAll(): Promise<void> {
    this.refreshing.set(true);
    try { await Promise.all([this.readServers(), this.readComputers()]); } finally { this.refreshing.set(false); }
  }

  private async readServers(): Promise<void> {
    const answer = await this.models.servers();
    if (this.took(answer)) await this.checkAll();
  }

  private async readComputers(): Promise<void> {
    const answer = await this.models.network();
    this.networkProblem.set('problem' in answer ? answer.problem : null);
    this.computers.set('problem' in answer ? [] : answer.computers);
  }

  private async checkAll(): Promise<void> { await Promise.all(this.servers().map(server => this.check(server.url))); }

  private async check(url: string): Promise<void> {
    if (!this.states().has(url)) this.setState(url, CHECKING);
    this.tookState(url, await this.models.look({ url }));
  }

  private tookState(url: string, answer: Answer<ServerState>): void {
    // A server that was removed while it was asked stays away.
    if (!this.servers().some(server => server.url === url)) return;
    this.setState(url, 'problem' in answer ? { state: 'refused', reason: answer.problem, wantsKey: false } : answer);
  }

  private setState(url: string, state: SeenState): void { this.states.update(all => new Map(all).set(url, state)); }

  /** Takes a new list of servers, or shows why there is none. */
  private took(answer: Answer<{ servers: ModelServer[] }>): boolean {
    if ('problem' in answer) { this.problem.set(answer.problem); return false; }
    this.servers.set(answer.servers);
    this.isKnown.set(true);
    const urls = new Set(answer.servers.map(server => server.url));
    this.states.update(all => new Map([...all].filter(([url]) => urls.has(url))));
    return true;
  }

  // ── What the buttons do ──

  async startStudio(): Promise<void> {
    this.starting.set(true);
    this.problem.set(null);
    const answer = await this.models.start();
    if ('problem' in answer) this.problem.set(answer.problem);
    this.starting.set(false);
    await this.refresh();
  }

  isWorking(url: string, model: ServerModel): boolean { return this.working().has(jobOf(url, model)); }

  /** Loads it, or takes it out of memory. A load that a question has already begun is waited for. */
  async toggle(url: string, model: ServerModel): Promise<void> {
    const job = jobOf(url, model);
    if (this.working().has(job)) return;
    this.problem.set(null);
    this.working.update(all => new Set(all).add(job));
    const answer = isOnDisk(model) ? await this.models.load({ url, model: model.id }) : await this.models.unload({ url, instance: model.instance ?? model.id });
    this.working.update(all => new Set([...all].filter(one => one !== job)));
    if (!('problem' in answer)) { this.tookState(url, answer); return; }
    if (answer.code !== 'cancelled') this.problem.set(answer.problem);
    await this.check(url);
  }

  stopLoading(url: string, model: ServerModel): void { void this.models.stopLoading({ url, model: model.id }); }

  /** One computer at a time, a few small requests each. */
  async look(computers: NetworkComputer[], byHand = true): Promise<void> {
    for (const { address } of computers) {
      if (this.looking().has(address)) continue;
      this.looking.update(all => new Set(all).add(address));
      const answer = await this.models.searchComputer({ address, byHand });
      this.looking.update(all => new Set([...all].filter(one => one !== address)));
      if ('problem' in answer) { if (byHand) this.problem.set(answer.problem); continue; }
      this.found.update(all => new Map(all).set(address, answer.found));
      this.took(answer);
    }
    await this.checkAll();
  }

  /** True when the server was added. */
  async add(name: string, url: string, key: string): Promise<boolean> {
    this.problem.set(null);
    const isAdded = this.took(await this.models.add({ url, name, ...(key ? { key } : {}) }));
    if (isAdded) void this.checkAll();
    return isAdded;
  }

  async remove(url: string): Promise<void> {
    this.problem.set(null);
    if (this.took(await this.models.remove({ url }))) await this.checkAll();
  }

  /** An empty key takes the kept one away. */
  async setKey(url: string, key: string): Promise<void> {
    this.problem.set(null);
    if (this.took(await this.models.setKey({ url, key: key || null }))) await this.check(url);
  }
}

export function hostOf(url: string): string { try { return new URL(url).hostname.toLowerCase(); } catch { return url; } }
const jobOf = (url: string, model: ServerModel): string => `${url}|${model.id}`;
