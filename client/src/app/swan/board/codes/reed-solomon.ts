/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The codewords that let a scanner repair a damaged code (Reed-Solomon). All square codes of this folder use it, each with
 *          its own field of numbers and its own first root.
 * SRP/DRY check: Pass - the arithmetic that MicroQR.swift and DataMatrix.swift each have for themselves, once.
 */

export class CheckField {
  private readonly powers: Int32Array;
  private readonly logs: Int32Array;

  /** `size` numbers, a power of two, with this polynomial. `firstRoot` is the power of 2 the divisor begins with: 0 for QR, 1 for the others. */
  constructor(private readonly size: number, polynomial: number, private readonly firstRoot: 0 | 1) {
    this.powers = new Int32Array(2 * size);
    this.logs = new Int32Array(size);
    for (let power = 0, value = 1; power < size - 1; power++) {
      this.powers[power] = this.powers[power + size - 1] = value;
      this.logs[value] = power;
      value <<= 1;
      if (value >= size) value ^= polynomial;
    }
  }

  times(one: number, other: number): number { return one && other ? this.powers[this.logs[one] + this.logs[other]] : 0; }
  /** 2 to this power. */
  power(exponent: number): number { return this.powers[exponent % (this.size - 1)]; }

  /** What is left of the data after dividing it by the product of the first `count` roots. */
  checks(data: readonly number[], count: number): number[] {
    const divisor = this.divisor(count), rest = new Array<number>(count).fill(0);
    for (const codeword of data) {
      const factor = codeword ^ rest[0];
      for (let place = 0; place < count; place++) rest[place] = (rest[place + 1] ?? 0) ^ this.times(divisor[place], factor);
    }
    return rest;
  }

  /** Highest power first, its leading 1 left out. */
  private divisor(count: number): number[] {
    const divisor = [...new Array<number>(count - 1).fill(0), 1];
    for (let root = 0; root < count; root++) {
      for (let place = 0; place < count; place++) divisor[place] = this.times(divisor[place], this.power(root + this.firstRoot)) ^ (divisor[place + 1] ?? 0);
    }
    return divisor;
  }
}
