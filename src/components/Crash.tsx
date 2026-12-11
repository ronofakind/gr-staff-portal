import React from 'react';

/** Dec 10 · if a screen crashes, show one short line + Reload instead of a blank page. */
export class Crash extends React.Component<{ children: React.ReactNode }, { err: boolean; msg: string }> {
  state = { err: false, msg: '' };
  static getDerivedStateFromError(e: unknown) { const x = e as Error; return { err: true, msg: `${x?.name ?? 'Error'}: ${x?.message ?? String(e)}`.slice(0, 220) }; }
  componentDidCatch(e: unknown) { console.error('[crash]', e); }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: 'var(--bg, #F4F0EA)' }}>
        <div style={{ textAlign: 'center', maxWidth: 320 }}>
          <p style={{ fontFamily: 'Inter, sans-serif', fontSize: 16, margin: '0 0 16px' }}>Something went wrong on this screen.</p>
          <p style={{ fontFamily: 'ui-monospace, monospace', fontSize: 11, color: '#8A8177', margin: '0 0 16px', wordBreak: 'break-word' }}>{this.state.msg} · {navigator.userAgent.replace(/^Mozilla\/5\.0 /, '').slice(0, 120)}</p>
          <button style={{ height: 44, padding: '0 22px', borderRadius: 12, border: 0, background: '#9B2226', color: '#fff', fontSize: 15, fontWeight: 600 }} onClick={() => location.reload()}>Reload</button>
        </div>
      </div>
    );
  }
}
