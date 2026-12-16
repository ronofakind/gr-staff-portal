// Dec 16 · staff party poll (migration 148). Same dates as public.party_poll_dates().
export const PARTY_DATES = ['2027-01-07', '2027-01-14', '2027-01-21', '2027-01-28'];
export const partyDay = (iso: string) => Number(iso.slice(8, 10));
export const partyLabel = (iso: string, lang: 'fr' | 'en') =>
  lang === 'fr' ? `Jeudi ${partyDay(iso)} janvier` : `Thursday, January ${partyDay(iso)}`;
export const partyLink = (token: string) => `${window.location.origin}/party/${token}`;
