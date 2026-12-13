import { QuarterTime } from '../components/QuarterTime';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import type { MeetingHours } from '../lib/meetings';
import { loadRates, byStaff, rateOn } from './pay';
import { eventsBetween, addDays, isoDay, endIso, startIso, periodOf, hoursBetween, chainHours, tTime, dLabel, flagsOf, flagText, type AEvent, type AShift } from './api';

type Row = { e: AEvent; s: AShift };
const hm24 = (iso: string | null) => iso ? new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'America/Toronto', hour: '2-digit', minute: '2-digit' }) : '';

export function Hours() {
  // Nov 24 · Today → event card "Hours ›" opens this page on one event (?d=date&e=event)
  const [sp, setSp] = useSearchParams(); const onlyEv = sp.get('e'); const dParam = sp.get('d');
  const [p, setP] = useState(periodOf(dParam && /^\d{4}-\d{2}-\d{2}$/.test(dParam) ? dParam : isoDay(new Date())));
  const [events, setEvents] = useState<AEvent[] | null>(null);
  const [closed, setClosed] = useState<string | null>(null);
  const [locked, setLocked] = useState(false); // push 77 · RBC file made → fixes become a Correction in the next open period
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, { in?: string; out?: string }>>({});
  const [why, setWhy] = useState<Record<string, string>>({});
  const [qs, setQs] = useState<{ id: string; shift_id: string; kind: string; claimed_at: string | null; note: string | null; created_at: string }[]>([]);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [mh, setMh] = useState<MeetingHours[]>([]); // push 38 · paid meetings in the period
  const today = isoDay(new Date());

  const load = async () => {
    const [evs, pp] = await Promise.all([eventsBetween(p.start, p.end), supabase.from('pay_periods').select('closed_at,locked_at').eq('start_date', p.start).maybeSingle()]);
    setEvents(evs.filter((e) => (onlyEv ? e.id === onlyEv : e.department !== 'bar'))); setClosed((pp.data?.closed_at as string) ?? null); setLocked(!!(pp.data as { locked_at?: string | null } | null)?.locked_at);
    supabase.rpc('meeting_hours', { p_from: p.start, p_to: p.end }).then(({ data, error }) => setMh(error ? [] : ((data ?? []) as MeetingHours[]).filter((x) => x.paid)));
    const ids = evs.flatMap((e) => e.shifts.map((x) => x.id));
    if (ids.length) { const { data: q } = await supabase.from('hours_questions').select('id,shift_id,kind,claimed_at,note,created_at').eq('status', 'open').in('shift_id', ids); setQs((q ?? []) as typeof qs); } else setQs([]);
  };
  useEffect(() => { setEvents(null); load(); }, [p.start, onlyEv]);

  const rows: Row[] = useMemo(() => (events ?? []).flatMap((e) => e.shifts.filter((s) => s.status !== 'declined').map((s) => ({ e, s }))), [events]);
  const past = rows.filter((r) => r.e.event_date < today || r.s.punches?.punch_out);
  const missing = past.filter((r) => !r.s.attendance && (!r.s.punches?.punch_in || !r.s.punches?.punch_out) && r.e.event_date < today);
  const worked = rows.filter((r) => r.s.punches?.punch_in && r.s.punches?.punch_out);
  const mtgHours = mh.filter((x) => x.ended).reduce((n, x) => n + Number(x.hours), 0);
  const ch = useMemo(() => chainHours(rows.filter((r) => !r.s.attendance).map((r) => ({ id: r.s.id, staff_id: r.s.staff_id, in: r.s.punches?.punch_in, out: r.s.punches?.punch_out, left: r.s.left_early }))), [rows]); // Dec 9 · no 4 h minimum when 2+ shifts that night
  const hb = (r: Row) => ch.get(r.s.id) ?? hoursBetween(r.s.punches?.punch_in ?? null, r.s.punches?.punch_out ?? null, r.s.left_early);
  const hours = worked.reduce((n, r) => n + hb(r), 0) + mtgHours;
  const flagged = rows.filter((r) => flagsOf(r.s).some((f) => f.flag === 'early' || f.flag === 'late'));
  const noShows = rows.filter((r) => r.s.attendance === 'no_show');
  const notes = rows.filter((r) => r.s.manager_note && !r.s.note_archived_at);
  const archivedNotes = rows.filter((r) => r.s.manager_note && r.s.note_archived_at);
  const [showArch, setShowArch] = useState(false);
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => { const ids = [...new Set(archivedNotes.map((r) => r.s.note_archived_by).filter(Boolean))] as string[]; if (ids.length) supabase.from('staff').select('id,full_name').in('id', ids).then(({ data }) => setNames(Object.fromEntries((data ?? []).map((x: { id: string; full_name: string }) => [x.id, x.full_name.split(' ')[0]])))); }, [archivedNotes.length]);
  const archiveNote = async (id: string, on: boolean) => {
    const { data: me } = await supabase.rpc('me');
    await supabase.from('shifts').update(on ? { note_archived_at: new Date().toISOString(), note_archived_by: me ?? null } : { note_archived_at: null, note_archived_by: null }).eq('id', id); load();
  };

  const people = useMemo(() => {
    const m = new Map<string, { name: string; rows: Row[] }>();
    for (const r of rows) { const k = r.s.staff_id; if (!m.has(k)) m.set(k, { name: r.s.staff?.full_name ?? '?', rows: [] }); m.get(k)!.rows.push(r); }
    return [...m.entries()].map(([id, v]) => ({ id, ...v, hours: v.rows.reduce((n, r) => n + hb(r), 0) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [rows, ch]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (r: Row) => {
    setErr('');
    const d = draft[r.s.id] ?? {};
    const inT = d.in ?? hm24(r.s.punches?.punch_in ?? null); const outT = d.out ?? hm24(r.s.punches?.punch_out ?? null);
    if (!inT) { setErr('Add a start time first.'); return; }
    const pin = startIso(r.e.event_date, inT); const pout = outT ? endIso(r.e.event_date, inT, outT) : null;
    const { error } = await supabase.rpc('manager_set_punch', { p_shift: r.s.id, p_in: pin, p_out: pout });
    if (error) { setErr(error.message); return; }
    if (locked) {
      const was = hoursBetween(r.s.punches?.punch_in ?? null, r.s.punches?.punch_out ?? null, r.s.left_early);
      const now = hoursBetween(pin, pout, r.s.left_early);
      const rate = rateOn(byStaff((await loadRates()) ?? [])[r.s.staff_id], r.e.event_date);
      if (now !== was && rate != null) {
        let np = periodOf(addDays(p.end, 1));
        for (let i = 0; i < 6; i++) { const { data: lk } = await supabase.from('pay_periods').select('locked_at').eq('start_date', np.start).maybeSingle(); if (!(lk as { locked_at?: string | null } | null)?.locked_at) break; np = periodOf(addDays(np.end, 1)); }
        const { data: me } = await supabase.rpc('me');
        const { error: e2 } = await supabase.from('pay_lines').insert({ staff_id: r.s.staff_id, period_start: np.start, kind: 'correction', amount: Math.round((now - was) * rate * 100) / 100, line_date: r.e.event_date,
          note: `${now > was ? '+' : ''}${now - was} h · ${r.e.title} ${dLabel(r.e.event_date)} (period locked)`, source: 'flag_fix', created_by: me });
        if (e2) setErr('Time saved, but the correction line failed: ' + e2.message);
      }
    }
    setDraft((x) => { const y = { ...x }; delete y[r.s.id]; return y; }); load();
  };
  const close = async (on: boolean) => {
    setBusy(true);
    const { data: me } = await supabase.rpc('me');
    const { error } = await supabase.from('pay_periods').upsert({ start_date: p.start, end_date: p.end, closed_at: on ? new Date().toISOString() : null, closed_by: on ? me : null });
    setBusy(false); if (error) setErr(error.message); else load();
  };
  const exportCsv = () => {
    const lines = [['Name', 'Date', 'Event', 'Start', 'End', 'Hours', 'Flag'].join(',')];
    for (const r of [...rows].sort((a, b) => (a.s.staff?.full_name ?? '').localeCompare(b.s.staff?.full_name ?? '') || a.e.event_date.localeCompare(b.e.event_date)))
      lines.push([r.s.staff?.full_name, r.e.event_date, r.e.title, tTime(r.s.punches?.punch_in ?? null), tTime(r.s.punches?.punch_out ?? null),
        hb(r), flagsOf(r.s).map(flagText).join(' ')].map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(','));
    for (const x of mh.filter((y) => y.ended)) lines.push([x.full_name, x.meeting_date, `MEETING · ${x.title}`, tTime(x.paid_in), tTime(x.paid_out), Number(x.hours), 'MEETING'].map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' })); a.download = `hours-${p.start}-to-${p.end}.csv`; a.click();
  };
  const step = (n: number) => setP(n < 0 ? periodOf(addDays(p.start, -1)) : periodOf(addDays(p.end, 1)));

  const times = (r: Row) => (
    <div className="row" style={{ gap: 6 }}>
      <QuarterTime className="tin" label="Start" value={draft[r.s.id]?.in ?? hm24(r.s.punches?.punch_in ?? null)} onChange={(v) => setDraft({ ...draft, [r.s.id]: { ...draft[r.s.id], in: v } })} />
      <QuarterTime className={'tin' + (!r.s.punches?.punch_out ? ' need' : '')} label="End" value={draft[r.s.id]?.out ?? hm24(r.s.punches?.punch_out ?? null)} onChange={(v) => setDraft({ ...draft, [r.s.id]: { ...draft[r.s.id], out: v } })} />
      {draft[r.s.id] && <button className="abtn sm dark" onClick={() => save(r)}>Save</button>}
    </div>
  );

  return (
    <div className="stack-lg">
      <div className="toolbar">
        <div className="row"><button className="sq" aria-label="Previous period" onClick={() => step(-1)}>‹</button>
          <div><div className="kick">HOURS &amp; PAY PERIOD</div><h1 className="serif-h">{dLabel(p.start, { month: 'short', day: 'numeric' })} – {dLabel(p.end, { month: 'short', day: 'numeric' })}</h1>
            <div className={'sm ' + (closed ? 'okc strong' : 'muted')}>{closed ? `Closed ${dLabel(closed.slice(0, 10))} · managers can’t edit` : 'Open · managers can still edit their events'}</div></div>
          <button className="sq" aria-label="Next period" onClick={() => step(1)}>›</button></div>
        <div className="row wrap">
          <button className="abtn" onClick={exportCsv}>Export hours (.csv)</button>
          {onlyEv ? null : closed ? <button className="abtn" disabled={busy} onClick={() => close(false)}>Reopen period</button>
            : <button className={'abtn ' + (missing.length ? '' : 'red')} disabled={busy} onClick={() => (!missing.length || window.confirm(`${missing.length} shifts still have missing times. Close anyway?`)) && close(true)}>
              {missing.length ? `Close pay period · fix ${missing.length} first` : 'Close pay period'}</button>}
        </div>
      </div>
      {err && <p className="error">{err}</p>}
      {onlyEv && <div className="card row" style={{ gap: 10, alignItems: 'center' }}><b className="grow">{events?.[0] ? `${events[0].title} · ${dLabel(events[0].event_date)} · only this event` : 'One event'}</b><button className="lnk" onClick={() => setSp({})}>All hours ›</button></div>}

      <div className="kpi5">
        <div className="k"><small>SHIFTS</small><b>{past.length}</b></div>
        <div className="k"><small>HOURS</small><b>{hours}</b></div>
        <div className={'k' + (missing.length ? ' redk' : '')}><small>MISSING TIMES</small><b>{missing.length}</b></div>
        <div className={'k' + (flagged.length ? ' amber' : '')}><small>LATE / EARLY</small><b>{flagged.length}</b></div>
        <div className="k"><small>NO-SHOWS</small><b>{noShows.length}</b></div>
      </div>

      {qs.length > 0 && (
        <section className="stack">
          <div className="sec"><span className="serif">Hours questions from staff</span><span className="muted sm">Fix it, or tell them it’s correct</span></div>
          <div className="adm-card" style={{ padding: '4px 16px' }}>
            {qs.map((q) => {
              const r = rows.find((x) => x.s.id === q.shift_id); if (!r) return null;
              const claimed = q.claimed_at ? hm24(q.claimed_at) : '';
              const fix = async () => {
                const inT = q.kind === 'start' && claimed ? claimed : hm24(r.s.punches?.punch_in ?? null);
                const outT = q.kind === 'end' && claimed ? claimed : hm24(r.s.punches?.punch_out ?? null);
                setDraft({ ...draft, [r.s.id]: { in: inT, out: outT } });
              };
              const resolve = async (st: 'fixed' | 'correct') => {
                if (st === 'fixed' && draft[r.s.id]) await save(r);
                const { data: me } = await supabase.rpc('me');
                await supabase.from('hours_questions').update({ status: st, resolved_at: new Date().toISOString(), resolved_by: me, answer_note: (why[q.id] ?? '').trim() || (st === 'fixed' && locked ? 'Fixed, added to your next pay.' : null) }).eq('id', q.id); load();
              };
              return (
                <div key={q.id} className="need">
                  <span className="dotr" />
                  <div className="grow"><b>{r.s.staff?.full_name} · {dLabel(r.e.event_date)} · {r.e.title}</b>
                    <span>Recorded {tTime(r.s.punches?.punch_in ?? null)} – {tTime(r.s.punches?.punch_out ?? null)} · says {q.kind === 'other' ? 'something else' : `${q.kind} ${q.claimed_at ? tTime(q.claimed_at) : ''}`}{q.note ? ` · “${q.note}”` : ''}</span>
                    <input className="hq-why" value={why[q.id] ?? ''} onChange={(e) => setWhy({ ...why, [q.id]: e.target.value })} placeholder="Short reason (optional · they see it)" /></div>
                  {draft[r.s.id] ? <>{times(r)}<button className="abtn sm ok" onClick={() => resolve('fixed')}>Save as fixed</button></>
                    : <><button className="abtn sm dark" onClick={fix}>Fix</button><button className="abtn sm" onClick={() => resolve('correct')}>It’s correct</button></>}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {missing.length > 0 && (
        <section className="stack">
          <div className="sec"><span className="serif">Fix before closing</span><span className="muted sm">type the time · saves as edited by you</span></div>
          <div className="adm-card" style={{ padding: '4px 16px' }}>
            {missing.map((r) => (
              <div key={r.s.id} className="need">
                <div className="grow"><b>{r.s.staff?.full_name} · {dLabel(r.e.event_date)} · {r.e.title}</b>
                  <span>{r.s.punches?.punch_in ? `Start ${tTime(r.s.punches.punch_in)} · end not punched` : 'No times entered'}</span></div>
                {times(r)}
              </div>
            ))}
          </div>
        </section>
      )}

      {(notes.length > 0 || archivedNotes.length > 0) && (
        <section className="stack">
          <div className="sec"><span className="serif">Notes from managers</span><span className="muted sm">{notes.length} open</span></div>
          <div className="adm-card" style={{ padding: '4px 16px' }}>
            {!notes.length && <div className="muted sm" style={{ padding: '12px 0' }}>No open notes.</div>}
            {notes.map((r) => <div key={r.s.id} className="need"><span>📝</span><div className="grow"><b>{r.s.staff?.full_name} · {dLabel(r.e.event_date)} · {r.e.title}</b><span>{r.s.manager_note}</span></div><button className="abtn sm" onClick={() => archiveNote(r.s.id, true)}>Archive</button></div>)}
          </div>
          {archivedNotes.length > 0 && <div className="arch-box">
            <button className="arch-toggle" onClick={() => setShowArch(!showArch)}>{showArch ? '▾' : '▸'} Archived · {archivedNotes.length}</button>
            {showArch && archivedNotes.map((r) => <div key={r.s.id} className="arch-row"><span className="grow"><b style={{ color: 'var(--ink)' }}>{r.s.staff?.full_name} · {dLabel(r.e.event_date)}</b> · {r.s.manager_note}<br />Archived {r.s.note_archived_by && names[r.s.note_archived_by] ? `by ${names[r.s.note_archived_by]} ` : ''}{new Date(r.s.note_archived_at!).toLocaleString('en-CA', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Toronto' })}</span><button className="abtn sm" onClick={() => archiveNote(r.s.id, false)}>Restore</button></div>)}
          </div>}
        </section>
      )}

      {mh.length > 0 && (
        <section className="stack">
          <div className="sec"><span className="serif">Meetings</span><span className="muted sm">paid like a shift · no 4-hour minimum · {mtgHours} h · tap to change</span></div>
          <div className="adm-card" style={{ padding: '4px 16px' }}>
            {mh.map((x) => (
              <Link key={x.meeting_id + x.staff_id} to={`/admin/meeting/${x.meeting_id}`} className="need">
                <span>👥</span>
                <div className="grow"><b>{x.full_name} · {dLabel(x.meeting_date)} · {x.title}</b>
                  <span>{tTime(x.paid_in)} – {tTime(x.paid_out)}{x.auto ? '' : ' · set by you'}{x.ended ? '' : ' · not over yet'}</span></div>
                <b className={x.ended ? 'okc' : 'muted'}>{Number(x.hours)} h</b>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="stack">
        <div className="sec"><span className="serif">By person</span><span className="muted sm">tap a name to see each shift</span></div>
        <div className="adm-card table-card">
          <table className="atable">
            <thead><tr><th>Name</th><th>Shifts</th><th>Hours</th><th>Flags</th></tr></thead>
            <tbody>
              {events === null && <tr><td colSpan={4} className="muted">Loading…</td></tr>}
              {people.map((x) => {
                const fl = x.rows.flatMap((r) => flagsOf(r.s).map(flagText));
                const miss = x.rows.some((r) => missing.includes(r));
                return (
                  <Fragment key={x.id}>
                    <tr className="click" onClick={() => setOpen(open === x.id ? null : x.id)}>
                      <td className="strong">{x.name}</td><td>{x.rows.length}</td><td>{x.hours}{miss ? <span className="accent"> + ?</span> : ''}</td>
                      <td>{fl.length ? <span className="ftag">{fl.join(' · ')}</span> : <span className="muted">—</span>}</td>
                    </tr>
                    {open === x.id && x.rows.map((r) => (
                      <tr key={r.s.id} className="sub"><td>{dLabel(r.e.event_date)} · {r.e.title}</td><td colSpan={2}>{times(r)}</td>
                        <td>{hb(r) || ''} {flagsOf(r.s).map((f) => <span key={f.flag} className="ftag">{flagText(f)}</span>)}
                          {r.s.early_reason && <><span className="ftag" title={r.s.early_note ?? ''}>EARLY · {r.s.early_reason}</span> <button className="lnk sm" onClick={async (ev) => { ev.stopPropagation(); const { error } = await supabase.from('shifts').update({ left_early: !r.s.left_early, early_seen_at: new Date().toISOString() }).eq('id', r.s.id); if (error) setErr(error.message); load(); }}>{r.s.left_early ? 'hours worked → 4 h min' : '4 h min → hours worked'}</button></>}</td></tr>
                    ))}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <p className="muted sm">Hours copy to the Staff Payroll sheet every night at 5 AM. After closing, run payroll as usual (RBC file, Cost of Labour in QuickBooks).</p>
    </div>
  );
}
