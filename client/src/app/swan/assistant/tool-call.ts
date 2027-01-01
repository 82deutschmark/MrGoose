/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Reads the inputs of one use of a tool, leniently, because models write them in several ways: a blank text counts as
 *          left out, "true" as a yes, a number written as text as a number, one text as a list of one, and a list or an object
 *          written as JSON text is opened. Every tool reads its inputs through here, so all of them take the same.
 *          Ported from ToolCall in AssistantProtocol.swift.
 * SRP/DRY check: Pass - reading only. Which inputs a tool has is mcp/swan-catalog.cjs; what it does with them is its tools-*.ts file.
 *          How sure somebody is, is read by surenessOf of core/librarian-answer.ts, as for the librarian's own answers.
 */
import type { ChainStep, ToolCall } from '../contracts';
import { surenessOf } from '../core/librarian-answer';

/** Spaces and tabs, as the Mac counts a blank text. A line break alone is not blank. */
const BLANK = /^[\p{Zs}\t]*$/u;
const WHOLE_NUMBER = /^[+-]?\d+$/;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

export class ToolInputs {
  constructor(private readonly call: ToolCall) {}

  get tool(): string { return this.call.tool; }
  /** Which assistant it is, such as "Claude Code". null when it did not say. */
  get by(): string | null { return this.call.by; }

  private get values(): Record<string, unknown> { return isRecord(this.call.arguments) ? this.call.arguments : {}; }

  /** The same, with a list or an object that was written as a text opened. A text that only begins like one stays as it is. */
  private opened(name: string): unknown {
    const value = this.values[name];
    if (typeof value !== 'string' || !/^\s*[[{]/.test(value)) return value;
    try { return JSON.parse(value) as unknown; } catch { return value; }
  }

  /** null when it is missing or blank, because models send "" for something they mean to leave out. */
  text(name: string): string | null {
    const value = this.values[name];
    return typeof value === 'string' && !BLANK.test(value) ? value : null;
  }

  flag(name: string): boolean {
    const value = this.values[name];
    if (typeof value === 'boolean') return value;
    if (value === 1 || value === 0) return value === 1;
    return this.text(name)?.toLowerCase() === 'true';
  }

  number(name: string): number | null {
    const value = this.values[name];
    if (typeof value === 'number' && Number.isFinite(value)) return Math.trunc(value);
    if (typeof value === 'boolean') return value ? 1 : 0;
    const text = this.text(name);
    return text !== null && WHOLE_NUMBER.test(text) ? Number(text) : null;
  }

  /** Several texts. One text alone counts as a list of one, because models write that too. */
  list(name: string): string[] | null {
    const value = this.opened(name);
    if (Array.isArray(value) && value.every(one => typeof one === 'string')) return value as string[];
    const text = this.text(name);
    return text === null ? null : [text];
  }

  /** The text exactly as it came, blank or not. */
  exact(name: string): string | null {
    const value = this.values[name];
    return typeof value === 'string' ? value : null;
  }

  /** Names with a text each. Numbers and true or false become text, as tick boxes and number boxes take those. */
  texts(name: string): Record<string, string> | null {
    const value = this.opened(name);
    if (!isRecord(value)) return null;
    const found: Record<string, string> = {};
    for (const [key, one] of Object.entries(value)) {
      if (typeof one === 'string') found[key] = one;
      else if (typeof one === 'number' || typeof one === 'boolean') found[key] = String(one);
    }
    return found;
  }

  /** How much, from 0 to 1, also when it was said in percent or as a text. null when it is missing. */
  share(name: string): number | null {
    const value = this.values[name];
    return value === undefined || value === null ? null : surenessOf(value);
  }

  /** Several things, each with inputs of its own that are read the way a call's are. One alone counts as a list of one. What is
   *  no such thing at all comes out as one without inputs. */
  items(name: string): ToolInputs[] | null {
    const value = this.opened(name), all = Array.isArray(value) ? value as unknown[] : isRecord(value) ? [value] : null;
    return all && all.map(one => new ToolInputs({ ...this.call, arguments: isRecord(one) ? one : {} }));
  }

  /** A chain of transforms: each a name, or a name with its setting. */
  get steps(): ChainStep[] {
    const value = this.opened('steps');
    return (Array.isArray(value) ? value as unknown[] : []).flatMap((step): ChainStep[] => {
      if (typeof step === 'string') return [{ id: step }];
      if (!isRecord(step) || typeof step['id'] !== 'string') return [];
      const param = step['param'];
      return [typeof param === 'string' || typeof param === 'number' ? { id: step['id'], param: String(param) } : { id: step['id'] }];
    });
  }
}
