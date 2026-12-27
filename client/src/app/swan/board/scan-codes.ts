/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Small codes a scanner can read, drawn as text: a small QR code, Data Matrix, Aztec, Micro QR and a barcode. They stand in
 *          the Codes group of the board beside the engine's own QR code, and run as steps of a chain ("code:aztec"). Nothing is
 *          asked of any service. CODE_STEPS in shell/swan.providers.ts joins SCAN_CODE_STEPS to the engine client.
 * SRP/DRY check: Pass - ScanCodes in ScanCodes.swift: names, settings and limits. Each pattern has a file of its own in codes/.
 */
import type { Answer, Transform } from '../contracts';
import type { CodeSteps } from '../engine/own-names';
import { aztec } from './codes/aztec';
import { barcodeStripes } from './codes/barcode';
import { dataMatrix } from './codes/data-matrix';
import { microQr } from './codes/micro-qr';
import { qrCode } from './codes/qr-code';
import { type Squares, drawnLarge, drawnSmall, framed } from './codes/squares';

type Setting = NonNullable<Transform['param']>;
interface ScanCode {
  /** The whole name of the step. */
  id: string;
  label: string;
  note: string;
  param: Setting;
  draw(text: string, setting: string): Answer<{ text: string }>;
}

const SIZE: Setting = { label: 'size', default: 'small', hint: 'small, or large for twice the width' };

/** A code of squares with this many light ones around it. */
const inSquares = (pattern: (text: string) => Squares | null, edge: number, tooLong = 'the text is too long for this code'): Pick<ScanCode, 'param' | 'draw'> => ({
  param: SIZE,
  draw(text, setting) {
    if (setting !== 'small' && setting !== 'large') return { problem: `size must be small or large, not “${setting}”` };
    const squares = pattern(text);
    if (!squares) return { problem: tooLong };
    return { text: (setting === 'small' ? drawnSmall : drawnLarge)(framed(squares, edge)) };
  },
});

export const SCAN_CODES: readonly ScanCode[] = [
  { id: 'code:small-qr', label: 'small qr', note: 'The same kind of code as qr code, in about a third of the characters.', ...inSquares(qrCode, 2) },
  {
    id: 'code:data-matrix', label: 'data matrix', note: 'The little square on parcels and medicine boxes. The smallest one for most texts.',
    ...inSquares(dataMatrix, 1, 'the text is too long: keep it to about 1,550 characters, or fewer with accents, emoji or other scripts'),
  },
  { id: 'code:aztec', label: 'aztec', note: 'The code on train tickets, with a bull\'s-eye in the middle. It needs no empty edge.', ...inSquares(aztec, 1) },
  {
    id: 'code:micro-qr', label: 'micro qr', note: 'A QR code with one corner square. Tiny, and only for a word or two: 15 letters at most, or 35 digits.',
    ...inSquares(microQr, 2, 'micro qr holds 15 letters at most, 21 if all are capitals, or 35 digits. Accented letters and emoji count as two or more'),
  },
  {
    id: 'code:barcode', label: 'barcode', note: 'Stripes, as on a shipping label (Code 128). Plain English letters, digits and signs, 30 at most.',
    param: { label: 'lines', default: '2', hint: 'how many lines tall, 1 to 10' }, draw: barcode,
  },
];

/** The light space a scanner needs at both ends of the stripes. */
const BARCODE_EDGE = 10;

function barcode(text: string, setting: string): Answer<{ text: string }> {
  const lines = /^\+?\d+$/.test(setting) ? Number(setting) : 0;
  if (lines < 1 || lines > 10) return { problem: 'lines must be a number from 1 to 10' };
  // It could hold more, but then the stripes are too thin to scan, or the line breaks.
  const bytes = new TextEncoder().encode(text);
  if (bytes.length > 30) return { problem: 'a barcode holds 30 characters at most' };
  if (bytes.some(byte => byte > 127)) return { problem: 'a barcode holds only plain English letters, digits and signs' };
  const edge = new Array<boolean>(BARCODE_EDGE).fill(false), stripes = [...edge, ...barcodeStripes(text), ...edge];
  // Every row is the same, so one line of quarter characters is the whole barcode.
  return { text: new Array<string>(lines).fill(drawnSmall([stripes, stripes])).join('\n') };
}

export const SCAN_CODE_STEPS: CodeSteps = {
  ids: SCAN_CODES.map(code => code.id),
  run(id, text, param) {
    const code = SCAN_CODES.find(one => one.id === id);
    if (!code) return { problem: 'this code is not in the app' };
    return text ? code.draw(text, param?.trim().toLowerCase() || code.param.default) : { text: '' };
  },
};
