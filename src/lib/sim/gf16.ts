// GF(16) built from the primitive polynomial x⁴ + x + 1, with α = 2 (the element x).

const exp = new Array<number>(30);
const log = new Array<number>(16).fill(-1);
{
  let x = 1;
  for (let i = 0; i < 15; i++) {
    exp[i] = x;
    log[x] = i;
    x <<= 1;
    if (x & 0x10) x ^= 0b10011;
  }
  for (let i = 15; i < 30; i++) exp[i] = exp[i - 15];
}

const mul = (a: number, b: number) => (a && b ? exp[log[a] + log[b]] : 0);
const inv = (a: number) => {
  if (!a) throw new RangeError("0 has no inverse");
  return exp[(15 - log[a]) % 15];
};
const div = (a: number, b: number) => mul(a, inv(b));
const pow = (a: number, n: number) => (a ? exp[(((log[a] * n) % 15) + 15) % 15] : n === 0 ? 1 : 0);

/** Evaluate a polynomial given lowest power first. */
function evalPoly(p: readonly number[], x: number): number {
  let y = 0;
  for (let i = p.length - 1; i >= 0; i--) y = mul(y, x) ^ p[i];
  return y;
}

export const gf = { exp, log, mul, inv, div, pow, evalPoly };

/** α^i as a 4-bit string, for display. */
export const bin4 = (a: number) => a.toString(2).padStart(4, "0");
