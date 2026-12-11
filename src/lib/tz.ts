/** Dec 10 · Montreal UTC offset in hours (e.g. -5) at a moment.
 *  Older Android browsers (Samsung Internet, old Chrome) don't know timeZoneName 'shortOffset' and crashed the
 *  team page (blank screen when ending someone). This reads the plain date parts instead, which every browser has. */
const FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Toronto', hour12: false, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
export function mtlOffsetHours(d: Date): number {
  const t = d.getTime();
  if (Number.isNaN(t)) return -5;
  const p: Record<string, number> = {};
  for (const x of FMT.formatToParts(d)) if (x.type !== 'literal') p[x.type] = Number(x.value);
  const asUtc = Date.UTC(p.year, (p.month || 1) - 1, p.day || 1, (p.hour || 0) % 24, p.minute || 0, p.second || 0);
  const off = Math.round((asUtc - Math.floor(t / 1000) * 1000) / 900000) / 4;
  return Number.isFinite(off) ? off : -5;
}
/** "HH:MM" → "HH:MM" with the hour kept in 0–23 (some phones write midnight as 24:xx). */
export const cleanHm = (hm: string) => { const [h, m] = hm.split(':').map(Number); return `${String((h || 0) % 24).padStart(2, '0')}:${String(m || 0).padStart(2, '0')}`; };
