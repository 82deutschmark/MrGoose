/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The stripes of a Code 128 barcode (ISO/IEC 15417) for a short text of plain ASCII, as narrow as they can be. The Mac asks
 *          its system for this pattern; Windows has none to ask.
 * SRP/DRY check: Pass - one row of stripes. How many lines tall it is drawn, and the limits, are scan-codes.ts.
 */

/** Dark, light, dark, light, dark, light: how wide each stripe is, by the number of the sign. */
const WIDTHS = `212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221
 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311
 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111
 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242
 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141
 411131 211412 211214 211232`.split(/\s+/);
const STOP = '2331112';

/** A has capitals and control characters, B capitals and small letters, C two digits to a sign. */
type Alphabet = 'A' | 'B' | 'C';
const ALPHABETS: readonly Alphabet[] = ['B', 'C', 'A'];
const START: Record<Alphabet, number> = { A: 103, B: 104, C: 105 };
const CHANGE: Record<Alphabet, number> = { A: 101, B: 100, C: 99 };

/** The sign for what stands here, and how many characters it takes. Null when this alphabet does not have it. */
function signAt(text: string, at: number, alphabet: Alphabet): { sign: number; length: number } | null {
  if (alphabet === 'C') return /^\d\d/.test(text.slice(at, at + 2)) ? { sign: Number(text.slice(at, at + 2)), length: 2 } : null;
  const code = text.charCodeAt(at);
  if (code >= 32 && code < 96) return { sign: code - 32, length: 1 };
  if (alphabet === 'A') return code < 32 ? { sign: code + 64, length: 1 } : null;
  return code >= 96 ? { sign: code - 32, length: 1 } : null;
}

/** The fewest signs for the rest of the text, from the back to the front. */
function shortest(text: string): number[] {
  const rests: Record<Alphabet, number[] | null>[] = [];
  rests[text.length] = { A: [], B: [], C: [] };
  for (let at = text.length - 1; at >= 0; at--) {
    const stay = {} as Record<Alphabet, number[] | null>;
    for (const alphabet of ALPHABETS) {
      const found = signAt(text, at, alphabet), rest = found && rests[at + found.length][alphabet];
      stay[alphabet] = found && rest ? [found.sign, ...rest] : null;
    }
    const best = { ...stay };
    for (const from of ALPHABETS) {
      for (const to of ALPHABETS) {
        const rest = stay[to];
        if (from !== to && rest && (!best[from] || rest.length + 1 < best[from].length)) best[from] = [CHANGE[to], ...rest];
      }
    }
    rests[at] = best;
  }
  const ways = ALPHABETS.flatMap(alphabet => (rests[0][alphabet] ? [[START[alphabet], ...rests[0][alphabet]]] : []));
  return ways.reduce((best, way) => (way.length < best.length ? way : best));
}

/** One row of squares, without an empty edge. The text has only characters below 128 and at least one. */
export function barcodeStripes(text: string): boolean[] {
  const signs = shortest(text);
  const check = signs.reduce((sum, sign, place) => sum + sign * Math.max(place, 1), 0) % 103;
  const widths = [...signs, check].map(sign => WIDTHS[sign]).join('') + STOP;
  return [...widths].flatMap((width, index) => new Array<boolean>(Number(width)).fill(index % 2 === 0));
}
