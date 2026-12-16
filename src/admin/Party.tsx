import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { PARTY_DATES, partyDay, partyLabel, partyLink } from '../lib/party';

type Row = { staff_id: string; full_name: string; token: string; dates: string[] | null; no_date: boolean; answered_at: string | null; tier?: string | null; ranking?: number | null };

/** Dec 16 · /admin/party: staff party poll results + each person's private link (migration 148). */
export function Party() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState<'all' | 'yes' | 'no'>('all');
  const [q, setQ] = useState('');
  const [tier, setTier] = useState<'all' | 'A' | 'B' | 'C' | 'none'>('all');
  const [open, setOpen] = useState<string | null>(null);
  const [copied, setCopied] = useState('');

  const load = () => supabase.rpc('party_poll_admin').then(({ data, error }) => {
    if (error) setErr(/party_poll/.test(error.message) ? 'Run migration 148_party_poll.sql in Supabase first.' : error.message);
    else setRows((data as Row[]) ?? []);
  });
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, []);

  const copy = async (key: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied(''), 1500); } catch { setCopied(''); }
  };

  if (err) return <div className="stack-lg"><div><div className="kick">STAFF PARTY</div><h1 className="serif-h">Staff party poll</h1></div><div className="cu-box amber">{err}</div></div>;
  if (!rows) return <div className="loading" />;

  const ans = rows.filter((r) => r.answered_at);
  const counts = PARTY_DATES.map((d) => ({ d, who: ans.filter((r) => (r.dates ?? []).includes(d)) }));
  const max = Math.max(0, ...counts.map((c) => c.who.length));
  const best = counts.filter((c) => max > 0 && c.who.length === max);
  const title = !ans.length ? 'No answers yet' : best.length === 1 ? `${partyLabel(best[0].d, 'en')} works for the most people` : `Tie: ${best.map((b) => 'Jan ' + partyDay(b.d)).join(' and ')}`;
  const ql = q.trim().toLowerCase();
  const inTier = (r: Row) => tier === 'all' || (tier === 'none' ? !r.tier : r.tier === tier);
  const tierCount = (t: 'A' | 'B' | 'C' | 'none') => rows.filter((r) => (t === 'none' ? !r.tier : r.tier === t)).length;
  const list = rows.filter((r) => inTier(r) && (tab === 'all' || (tab === 'yes' ? r.answered_at : !r.answered_at)) && (!ql || r.full_name.toLowerCase().includes(ql)))
    .sort((a, b) => (tier === 'all' ? 0 : (a.ranking ?? 9999) - (b.ranking ?? 9999)) || a.full_name.localeCompare(b.full_name));
  const allLinks = list.map((r) => `${r.full_name}: ${partyLink(r.token)}`).join('\n');

  return (
    <div className="stack-lg">
      <div><div className="kick">STAFF PARTY · JANUARY 2027</div><h1 className="serif-h">{title}</h1></div>
      <div className="pa-sum">
        <div><b>{ans.length}</b><span>answered</span></div>
        <div><b>{rows.length - ans.length}</b><span>not yet</span></div>
        <div><b>{ans.filter((r) => r.no_date).length}</b><span>can’t come</span></div>
      </div>
      <div className="stack">
        {counts.map(({ d, who }) => (
          <button key={d} type="button" className={'pa-bar' + (max > 0 && who.length === max ? ' best' : '')} onClick={() => setOpen(open === d ? null : d)} aria-expanded={open === d}>
            <div className="row"><b>{partyLabel(d, 'en')}</b><span>{who.length}</span></div>
            <div className="pa-tr"><i style={{ width: `${ans.length ? (who.length / ans.length) * 100 : 0}%` }} /></div>
            {open === d && <div className="pa-names">{who.map((r) => r.full_name).join(' · ') || 'Nobody yet'}</div>}
          </button>
        ))}
      </div>
      <div className="pa-tabs">
        <span className="pa-lbl">Wave</span>
        {([['all', 'All tiers'], ['A', 'Tier A'], ['B', 'Tier B'], ['C', 'Tier C'], ['none', 'No tier']] as const).map(([k, l]) => (
          <button key={k} type="button" className={tier === k ? 'on' : ''} onClick={() => setTier(k)}>{l}{k !== 'all' && <small> {tierCount(k)}</small>}</button>
        ))}
      </div>
      <div className="pa-tabs">
        {([['all', 'Everyone'], ['yes', 'Answered'], ['no', 'Not yet']] as const).map(([k, l]) => <button key={k} type="button" className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
        <button type="button" onClick={() => copy('all', allLinks)}>{copied === 'all' ? '✓ Copied' : `Copy ${list.length} links`}</button>
        <input type="search" placeholder="Find a name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a name" />
      </div>
      <div className="adm-card" style={{ padding: '2px 16px' }}>
        {list.map((r) => (
          <div key={r.staff_id} className="pa-p">
            <span className="n">{r.full_name}{r.tier && <span className="pa-tier">{r.tier}</span>}<br /><span className="a">{!r.answered_at ? 'No answer yet' : r.no_date ? 'Can’t make any' : (r.dates ?? []).map((d) => 'Jan ' + partyDay(d)).join(', ')}</span></span>
            {r.answered_at ? <span className="pa-tag">✓</span> : <span className="pa-tag w">waiting</span>}
            <button type="button" className="pa-cp" onClick={() => copy(r.staff_id, partyLink(r.token))}>{copied === r.staff_id ? '✓ Copied' : 'Copy link'}</button>
          </div>
        ))}
        {!list.length && <div className="pa-p"><span className="n a">Nobody here.</span></div>}
      </div>
    </div>
  );
}
