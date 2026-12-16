import { Activity, type ReactNode } from 'react';
import { CRAZYGAMES_BUILD } from '../platformBuild';

export function LandscapeGate({ blocked, children, fullscreen, expanded, notice }: {
  blocked: boolean; children: ReactNode; fullscreen?: () => void; expanded?: boolean; notice?: string;
}) {
  return (
    <>
      {/* Suspend timers, input listeners and modal dialogs without losing the current screen. */}
      <Activity mode={blocked ? 'hidden' : 'visible'}>
        <div className={CRAZYGAMES_BUILD ? 'game-shell crazygames-shell' : 'game-shell'} inert={blocked}>
          {children}
        </div>
      </Activity>
      {blocked && (
        <main className="rotate-overlay" aria-labelledby="rotate-title">
          <div className="rotate-card">
            <svg className="rotate-icon" viewBox="0 0 104 104" fill="none" aria-hidden="true"
              stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 39A43 43 0 0 1 39 11M27 7l12 4-5 12M93 65A43 43 0 0 1 65 93m12 4-12-4 5-12" />
              <g stroke="#fff">
                <rect x="35" y="20" width="34" height="64" rx="6" />
                <path d="M48 75h8" strokeWidth="3" />
                <path d="M54 37 42 55h9l-2 11 13-18h-9z" fill="currentColor" stroke="none" />
              </g>
            </svg>
            <h2 id="rotate-title">Turn your phone sideways</h2>
            <p>If the screen stays upright, turn on <strong>Auto-rotate</strong>.</p>
            {fullscreen && <button className="primary-btn compact-btn" type="button" onClick={fullscreen}>
              {expanded ? 'Exit Fullscreen' : 'Fullscreen'}
            </button>}
          </div>
        </main>
      )}
      {notice && <div className="fullscreen-notice" role="status">{notice}</div>}
    </>
  );
}
