// Periodic IRR by bisection on NPV, robust for cash flows with one sign change.
export function irr(cash: number[]): number | null {
  const hasNeg = cash.some((c) => c < 0);
  const hasPos = cash.some((c) => c > 0);
  if (!hasNeg || !hasPos) return null;
  const npv = (r: number) => cash.reduce((s, c, t) => s + c / Math.pow(1 + r, t), 0);
  let lo = -0.99;
  let hi = 1;
  let fLo = npv(lo);
  let fHi = npv(hi);
  while (fLo * fHi > 0 && hi < 100) {
    hi *= 2;
    fHi = npv(hi);
  }
  if (fLo * fHi > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const f = npv(mid);
    if (Math.abs(f) < 1e-7) return mid;
    if (f * fLo < 0) {
      hi = mid;
    } else {
      lo = mid;
      fLo = f;
    }
  }
  return (lo + hi) / 2;
}

export const annualise = (monthly: number | null): number | null =>
  monthly === null ? null : Math.pow(1 + monthly, 12) - 1;
