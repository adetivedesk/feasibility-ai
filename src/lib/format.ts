export const qar = (x: number, cur = 'QAR') => {
  const a = Math.abs(x);
  if (a >= 1e9) return `${cur} ${(x / 1e9).toFixed(2)}bn`;
  if (a >= 1e6) return `${cur} ${(x / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `${cur} ${Math.round(x).toLocaleString('en-US')}`;
  return `${cur} ${x.toFixed(0)}`;
};
export const pct = (x: number | null | undefined, d = 1) => (x === null || x === undefined || !isFinite(x) ? 'n/a' : `${(x * 100).toFixed(d)}%`);
export const num = (x: number, d = 0) => x.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
export const mult = (x: number) => `${x.toFixed(2)}x`;
export const dateStr = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};
export const dateTime = (iso: string) => {
  const d = new Date(iso);
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};
export const monthDate = (start: string, t: number) => {
  const d = new Date(start);
  d.setMonth(d.getMonth() + t);
  return d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
};
