/*
 * Author: Claude Opus 5.6
 * Date: 26-Dec-2026
 * PURPOSE: The working text of each Tools screen, remembered between starts, and the hand-off of a text from one
 *          screen to another (Transform, Tone, Markers, Tape). Uses this window's localStorage only.
 * SRP/DRY check: Pass - text and small settings only; each screen decides what they mean.
 */
import { Injectable, WritableSignal, effect, signal } from '@angular/core';

export type ToolId = 'transform' | 'tone' | 'markers' | 'tape';
export const TOOLS: { path: ToolId; label: string }[] = [
  { path: 'transform', label: 'Transform' },
  { path: 'tone', label: 'Tone' },
  { path: 'markers', label: 'Markers' },
  { path: 'tape', label: 'Tape' },
];

/** A signal kept in localStorage. Call it where a signal effect may be created (a field or a constructor). */
export function remembered<T>(key: string, start: T): WritableSignal<T> {
  const full = `mg.tools.${key}.v1`;
  let first = start;
  try { const saved = localStorage.getItem(full); if (saved != null) first = JSON.parse(saved) as T; } catch { /* unreadable: start afresh */ }
  const value = signal<T>(first);
  effect(() => { const now = value(); try { localStorage.setItem(full, JSON.stringify(now)); } catch { /* storage full: this session still works */ } });
  return value;
}

@Injectable({ providedIn: 'root' })
export class ToolTextStore {
  readonly transform = remembered('text.transform', '');
  readonly tone = remembered('text.tone', '');
  readonly markers = remembered('text.markers', '');
  /** Tape has many boxes: a text sent there becomes its closing message. The Tape screen takes it and sets this back to null. */
  readonly tape = signal<string | null>(null);

  send(to: ToolId, text: string) { this[to].set(text); }
}
