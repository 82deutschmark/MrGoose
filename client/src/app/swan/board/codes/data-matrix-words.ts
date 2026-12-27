/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The ways a text can be written in the codewords of a Data Matrix: ASCII, C40, Text and plain bytes. The code tries them
 *          in this order for each size, so the first that fits is the smallest.
 * SRP/DRY check: Pass - the first half of DataMatrix.swift. Sizes and squares are data-matrix.ts.
 */

/** The codewords for a code with this much room, or null when they do not fit. */
export type Way = (room: number) => number[] | null;

/** 241 27 says that the bytes after it are UTF-8. Without it, readers guess. */
const UTF8 = [241, 27];

export function waysToWrite(bytes: number[]): Way[] {
  if (bytes.some(byte => byte > 127)) return [room => plainBytes(bytes, UTF8, room)];
  const plain = ascii(bytes);
  return [room => (plain.length <= room ? plain : null), triples(bytes, false), triples(bytes, true), room => plainBytes(bytes, [], room)];
}

const isDigit = (byte: number | undefined): boolean => byte !== undefined && byte >= 48 && byte <= 57;

/** One codeword to a character, or to two digits in a row. */
function ascii(bytes: number[]): number[] {
  const words: number[] = [];
  for (let at = 0; at < bytes.length; at++) {
    if (isDigit(bytes[at]) && isDigit(bytes[at + 1])) {
      words.push(130 + 10 * (bytes[at] - 48) + bytes[at + 1] - 48);
      at++;
    } else words.push(bytes[at] + 1);
  }
  return words;
}

/** C40, and Text, which is the same with capitals and small letters swapped: three values to two codewords. A space, a digit or
 *  a favoured letter is one value, anything else two. */
function triples(bytes: number[], isSmall: boolean): Way {
  const values: number[] = [];
  // Where each character starts, so that whole characters can be taken off the end.
  const starts: number[] = [];
  for (const byte of bytes) {
    starts.push(values.length);
    values.push(...valuesOf(byte, isSmall));
  }
  let end = bytes.length;
  if (values.length % 3 === 2) values.push(0);
  while (values.length % 3 !== 0) values.length = starts[--end];
  /** Everything up to the last whole triple, with the codeword that starts this way of writing. */
  const body = [isSmall ? 239 : 230];
  for (let at = 0; at < values.length; at += 3) {
    const packed = 1600 * values[at] + 40 * values[at + 1] + values[at + 2] + 1;
    body.push(packed >> 8, packed & 255);
  }
  const tail = ascii(bytes.slice(end));
  return room => {
    // 254 goes back to ASCII. A code that is full, or has room for just one more codeword, goes back without it.
    if (body.length + tail.length === room && tail.length <= 1) return [...body, ...tail];
    return body.length + 1 + tail.length <= room ? [...body, 254, ...tail] : null;
  };
}

/** 0, 1 and 2 in front pick one of three further sets. */
function valuesOf(code: number, isSmall: boolean): number[] {
  if (code === 32) return [3];
  if (isDigit(code)) return [code - 44];
  if (code >= 65 && code <= 90) return isSmall ? [2, code - 64] : [code - 51];
  if (code >= 97 && code <= 122) return isSmall ? [code - 83] : [2, code - 96];
  if (code <= 31) return [0, code];
  if (code <= 47) return [1, code - 33];
  if (code <= 64) return [1, code - 43];
  return code <= 95 ? [1, code - 69] : [2, code - 96];
}

/** The bytes as they are, after their number. Number and bytes are scrambled by position, as the standard asks. */
function plainBytes(bytes: number[], start: number[], room: number): number[] | null {
  const count = bytes.length, free = room - start.length - 1;
  let length: number[];
  if (count <= 249 && count + 1 <= free) length = [count];
  else if (count > 249 && count + 2 <= free) length = [Math.floor(count / 250) + 249, count % 250];
  else if (count + 1 === free) length = [0];   // all the way to the end
  else return null;
  const words = [...start, 231];
  for (const byte of [...length, ...bytes]) words.push((byte + 149 * (words.length + 1) % 255 + 1) % 256);
  return words;
}
