import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { PARTY_DATES, partyLabel } from '../lib/party';

type Lang = 'fr' | 'en';
type Info = { name: string; lang: Lang; dates: string[] | null; no_date: boolean; answered_at: string | null };

const T = {
  en: { hi: (n: string) => `Hi ${n}!`, sub: 'Our staff party is on a Thursday in January. Tick every date you can make it.', multi: 'You can pick more than one date.', due: 'Please answer by Tuesday, December 23. No answer by then means we’ll assume you can’t make it.',
    no: 'I can’t make it this time 😢', save: 'Send my answer', saving: 'Sending…', ok: 'Thanks, got it!', okp: 'Your answer:', none: 'I can’t make it this time 😢',
    chg: 'Change my answer', note: 'Only you have this link. Open it again any time to change your answer.',
    dead: 'This link doesn’t work', deadp: 'Ask Ronnie for your personal link.', err: 'Something went wrong. Try again in a minute.' },
  fr: { hi: (n: string) => `Salut ${n}!`, sub: 'Notre party du personnel aura lieu un jeudi de janvier. Coche toutes les dates où tu es disponible.', multi: 'Tu peux choisir plus d’une date.', due: 'Réponds d’ici le mardi 23 décembre. Sans réponse, on va assumer que tu ne peux pas venir.',
    no: 'Je ne pourrai pas être là cette fois 😢', save: 'Envoyer ma réponse', saving: 'Envoi…', ok: 'Merci, c’est noté!', okp: 'Ta réponse :', none: 'Je ne pourrai pas être là cette fois 😢',
    chg: 'Modifier ma réponse', note: 'Ce lien est seulement pour toi. Rouvre-le quand tu veux pour changer ta réponse.',
    dead: 'Ce lien ne fonctionne pas', deadp: 'Demande ton lien personnel à Ronnie.', err: 'Oups, une erreur. Réessaie dans une minute.' },
};

/** /party/<token>: the personal staff party link. No login: the token is the person. One answer each, editable. */
export function Party({ token }: { token: string }) {
  const [info, setInfo] = useState<Info | null | undefined>(undefined);
  const [lang, setLang] = useState<Lang>('fr');
  const [pick, setPick] = useState<Set<string>>(new Set());
  const [no, setNo] = useState(false);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    supabase.rpc('party_poll_get', { p_token: token }).then(({ data, error }) => {
      const d = (error ? null : data) as Info | null;
      setInfo(d);
      if (!d) return;
      setLang(d.lang === 'en' ? 'en' : 'fr');
      setPick(new Set(d.dates ?? []));
      setNo(!!d.no_date);
      setDone(!!d.answered_at);
    });
  }, [token]);

  const t = T[lang];
  const toggle = (iso: string) => { setNo(false); setPick((p) => { const n = new Set(p); if (n.has(iso)) n.delete(iso); else n.add(iso); return n; }); };
  const send = async () => {
    setBusy(true); setErr('');
    const { data, error } = await supabase.rpc('party_poll_save', { p_token: token, p_dates: no ? [] : [...pick], p_no_date: no });
    setBusy(false);
    if (error || !data) { setErr(t.err); return; }
    setDone(true);
  };

  if (info === undefined) return <div className="loading" />;
  const head = (
    <div className="pp-top">
      <img src="/logo-mark.png" alt="G&R" />
      <div className="pp-lang">
        {(['fr', 'en'] as Lang[]).map((l) => <button key={l} type="button" className={lang === l ? 'on' : ''} onClick={() => setLang(l)}>{l.toUpperCase()}</button>)}
      </div>
    </div>
  );

  return (
    <main className="v2 pp">
      {head}
      {!info ? (
        <div className="pp-ok"><div className="serif pp-hi">{t.dead}</div><p className="pp-sub">{t.deadp}</p></div>
      ) : done ? (
        <div className="pp-ok">
          <div className="pp-ck">✓</div>
          <div className="serif pp-hi">{t.ok}</div>
          <p className="pp-sub">{t.okp}</p>
          <ul>{no ? <li>{t.none}</li> : PARTY_DATES.filter((d) => pick.has(d)).map((d) => <li key={d}>{partyLabel(d, lang)}</li>)}</ul>
          <button type="button" className="cu-btn line" onClick={() => setDone(false)}>{t.chg}</button>
          <p className="pp-note">{t.note}</p>
        </div>
      ) : <>
        <div className="serif pp-hi">{t.hi(info.name)}</div>
        <p className="pp-sub">{t.sub}</p>
        <p className="pp-multi">✓ {t.multi}</p>
        <p className="pp-due">{t.due}</p>
        {PARTY_DATES.map((d) => (
          <button key={d} type="button" className={'pp-d' + (pick.has(d) ? ' on' : '')} aria-pressed={pick.has(d)} onClick={() => toggle(d)}>
            <span className="pp-bx">{pick.has(d) ? '✓' : ''}</span><span><b>{partyLabel(d, lang)}</b><small>2027</small></span>
          </button>
        ))}
        <button type="button" className={'pp-d pp-no' + (no ? ' on' : '')} aria-pressed={no} onClick={() => { setNo(!no); if (!no) setPick(new Set()); }}>
          <span className="pp-bx">{no ? '✓' : ''}</span><span>{t.no}</span>
        </button>
        {err && <div className="cu-box amber">{err}</div>}
        <button type="button" className="cu-btn" disabled={busy || (!no && pick.size === 0)} onClick={send}>{busy ? t.saving : t.save}</button>
        <p className="pp-note">{t.note}</p>
      </>}
    </main>
  );
}
