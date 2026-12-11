import React from 'react';

/** Dec 10 · if a screen crashes, show one short line + Reload instead of a blank page. */
export class Crash extends React.Component<{ children: React.ReactNode }, { err: boolean }> {
  state = { err: false };
  static getDerivedStateFromError() { return { err: true }; }
  componentDidCatch(e: unknown) { console.error('[crash]', e); }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: 'var(--bg, #F4F0EA)' }}>
        <div style={{ textAlign: 'center', maxWidth: 320 }}>
          <p style={{ fontFamily: 'Inter, sans-serif', fontSize: 16, margin: '0 0 16px' }}>Something went wrong on this screen.</p>
          <button style={{ height: 44, padding: '0 22px', borderRadius: 12, border: 0, background: '#9B2226', color: '#fff', fontSize: 15, fontWeight: 600 }} onClick={() => location.reload()}>Reload</button>
        </div>
      </div>
    );
  }
}
