/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Which box of the Arena's form each fenced text of a model's answer is for. Strong models write the full name on the
 *          fence; small ones put it in a heading or a line above, so those are followed too. Reads only: the screens fill in.
 *          The FillingsModule of core.ts. Ported from Fillings.swift.
 * SRP/DRY check: Pass - splitting an answer is markup.ts, reading one name is box-names.ts, finding a box is form-places.ts.
 */
import type { ArenaForm, FillTarget, Filling, Scenario } from '../contracts';
import { BoxNames, type NameContext, type NameMeaning, type NamedSurface, isSameSurface } from './box-names';
import { type FenceBlock, type MarkupBlock, markupOf } from './markup';

/** A line counts as deeper than any heading. */
const LINE_LEVEL = 7;

export function isSameTarget(one: FillTarget, other: FillTarget): boolean {
  if ('field' in one || 'field' in other) return 'field' in one && 'field' in other && one.field === other.field;
  return one.name === other.name && one.spot.place === other.spot.place && one.spot.copy === other.spot.copy && one.spot.field === other.spot.field;
}

/** Where a text goes that an answer calls by this name. Its surface may still have to be added. Null unless the name is clear. */
export function targetNamed(label: string, form: ArenaForm | null, scenario: Scenario): FillTarget | null {
  const names = new BoxNames(scenario, form);
  return names.targetOf(names.ofFence(label), { kind: 'none' }, null);
}

/** Follows an answer from block to block, remembering what the lines above a fence named. */
class AnswerReader {
  /** The surface a heading or line named, for the short blocks after it, and how deep that heading was. */
  private context: NameContext = { kind: 'none' };
  private depth = LINE_LEVEL;
  /** The surface named last. A lone "body" after a text for surface 2 hardly means surface 1. */
  private last: NamedSurface | null = null;
  /** What the line right before says. */
  private before: NameMeaning = { kind: 'unknown' };

  constructor(private readonly names: BoxNames) {}

  line(line: string, level: number): void {
    // A heading as high as the surface's own begins something else.
    if (level <= this.depth && level < LINE_LEVEL) this.context = { kind: 'none' };
    this.before = this.names.ofLine(line, this.context);
    if (this.before.kind === 'surface') {
      this.context = { kind: 'surface', surface: this.before.surface };
      this.depth = level;
      this.last = this.before.surface;
    } else if (this.before.kind === 'unclear') {
      this.context = { kind: 'unclear' };
      this.depth = level;
    } else if (this.before.kind === 'box') this.leaveFor(this.before.surface);
  }

  fence(block: FenceBlock): FillTarget | null {
    const said = this.names.ofFence(block.label), target = this.targetFor(said, block.label);
    if (said.kind === 'box') this.leaveFor(said.surface);
    this.forgetLine();
    return block.closed ? target : null;
  }

  forgetLine(): void { this.before = { kind: 'unknown' }; }

  private leaveFor(surface: NamedSurface | null): void {
    if (this.context.kind === 'surface' && !isSameSurface(this.context.surface, surface)) {
      this.context = { kind: 'none' };
      this.depth = LINE_LEVEL;
    }
    this.last = surface ?? this.last;
  }

  private targetFor(said: NameMeaning, label: string): FillTarget | null {
    const { names, before, context, last } = this;
    if (said.kind === 'unknown' && (before.kind === 'box' || before.kind === 'field')) return names.targetOf(before, context, last);
    // Half the name on the line, the other half on the fence.
    if (said.kind === 'surface' && before.kind === 'field') return names.targetOf(before, { kind: 'surface', surface: said.surface }, null);
    if (said.kind === 'field' && before.kind === 'box') {
      // Filled only when both say the same.
      const same = before.surface && names.targetOf(said, { kind: 'surface', surface: before.surface }, null);
      return same && isSameTarget(same, before.target) ? before.target : null;
    }
    // Counts as the field only below the name of its surface.
    if (said.kind === 'unknown' && names.isText(label)) return context.kind === 'surface' ? names.targetOf({ kind: 'field', name: 'text' }, context, null) : null;
    return names.targetOf(said, context, last);
  }
}

/** The box each fenced text is for, by the position of its block. */
export function targetsInBlocks(blocks: MarkupBlock[], form: ArenaForm | null, scenario: Scenario): Map<number, FillTarget> {
  const reader = new AnswerReader(new BoxNames(scenario, form)), found = new Map<number, FillTarget>();
  blocks.forEach((block, index) => {
    switch (block.kind) {
      case 'heading': reader.line(block.text, block.level); break;
      case 'item': reader.line(block.text, LINE_LEVEL); break;
      case 'text': for (const line of block.text.split(/\r?\n/)) if (line) reader.line(line, LINE_LEVEL); break;
      case 'fence': {
        const target = reader.fence(block);
        if (target) found.set(index, target);
        break;
      }
      default: reader.forgetLine();
    }
  });
  return found;
}

/** Every fenced text that says where it goes. Of two for one box, the last counts. An empty one empties it. */
export function fillingsInBlocks(blocks: MarkupBlock[], form: ArenaForm | null, scenario: Scenario): Filling[] {
  let found: Filling[] = [];
  for (const [index, target] of targetsInBlocks(blocks, form, scenario)) {
    const block = blocks[index];
    if (block.kind === 'fence') found = [...found.filter(one => !isSameTarget(one.target, target)), { target, text: block.text }];
  }
  return found;
}

export function fillingsFromAnswer(answer: string, form: ArenaForm, scenario: Scenario): Filling[] {
  return fillingsInBlocks(markupOf(answer), form, scenario);
}
