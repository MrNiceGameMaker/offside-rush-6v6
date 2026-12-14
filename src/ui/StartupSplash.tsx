import { useEffect, useRef, useState } from 'react';
import './startupSplash.css';

const MINIMUM_DISPLAY_MS = 3000;
const ARTWORK_TIMEOUT_MS = 7500;

export function StartupSplash({ onComplete }: { onComplete: () => void }) {
  const artworkReady = useRef(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const startedAt = performance.now();
    let frame: number;
    let completedAt: number | undefined;
    const tick = (now: number) => {
      const elapsed = now - startedAt;
      if (elapsed >= MINIMUM_DISPLAY_MS && (artworkReady.current || elapsed >= ARTWORK_TIMEOUT_MS)) {
        completedAt ??= now;
        setProgress(100);
        if (now - completedAt >= 100) {
          onComplete();
          return;
        }
      } else {
        setProgress(Math.min(98, Math.floor(elapsed / MINIMUM_DISPLAY_MS * 100)));
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [onComplete]);

  const settleArtwork = () => { artworkReady.current = true; };

  return (
    <main className="startup-splash" aria-labelledby="startup-title">
      <picture className="startup-art">
        <source media="(orientation: portrait)" srcSet="./assets/goal-giant-celebration-mobile.webp" />
        <img src="./assets/goal-giant-celebration.webp" alt="" fetchPriority="high"
          onLoad={settleArtwork} onError={settleArtwork} />
      </picture>
      <div className="startup-copy">
        <h1 id="startup-title">Goal <span>Giant</span></h1>
        <progress aria-label="Loading Goal Giant" max={100} value={progress} />
      </div>
    </main>
  );
}
