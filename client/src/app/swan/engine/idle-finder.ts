/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Finds the names on a board that would leave a text as it is, so that they can be dimmed. Only the newest question counts:
 *          asking again stops the one before. Used by Transform and Mix. Ported from IdleFinder in TransformChain.swift.
 * SRP/DRY check: Pass - turns `available` round and drops what is out of date. The work is done in the engine's second worker.
 */
import type { Answer, SwanEngine } from '../contracts';

export class IdleFinder {
  private asked: AbortController | null = null;

  constructor(private readonly engine: Pick<SwanEngine, 'available'>) {}

  /** The names, out of all of them, that would do nothing to this text. */
  async idle(text: string, names: Iterable<string>): Promise<Answer<Set<string>>> {
    this.stop();
    const asked = this.asked = new AbortController();
    const working = await this.engine.available(text, asked.signal);
    if (this.asked === asked) this.asked = null;
    if ('problem' in working) return working;
    const known = new Set(working);
    return new Set([...names].filter(name => !known.has(name)));
  }

  stop(): void {
    this.asked?.abort();
    this.asked = null;
  }
}
