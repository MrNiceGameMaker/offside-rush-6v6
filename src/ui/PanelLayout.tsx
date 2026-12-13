import { useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';

/**
 * Keep a menu's natural layout for normal screens. Measure the available space
 * after safe-area padding, headers and font loading. Only shrink the remaining
 * overflow, e.g. on a short phone with the browser toolbar showing.
 */
export function FitPanel({ children }: { children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = frame.current!;
    const page = content.current!;
    const fit = () => {
      if (!box.clientHeight || !page.offsetHeight) return;
      const scale = Math.min(1, box.clientHeight / page.offsetHeight, box.clientWidth / page.offsetWidth);
      page.style.setProperty('--page-scale', String(scale));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    observer.observe(page);
    return () => observer.disconnect();
  }, []);

  return <div className="panel-space" ref={frame}>
    <div className="panel-content" ref={content}>{children}</div>
  </div>;
}

export function PanelTabs<T extends string>({ label, options, active, onChange }: {
  label: string;
  options: readonly (readonly [T, string])[];
  active: T;
  onChange: (id: T) => void;
}) {
  return <div className="panel-tabs" role="group" aria-label={label}>
    {options.map(([id, text]) => (
      <button type="button" key={id} aria-pressed={id === active} onClick={() => onChange(id)}>
        {text}
      </button>
    ))}
  </div>;
}

export function PagedList<T>({ items, count, label, children }: {
  items: readonly T[];
  count: number;
  label: string;
  children: (items: readonly T[]) => ReactNode;
}) {
  const [requested, select] = useState(0);
  const pages = Math.ceil(items.length / count);
  const page = Math.max(0, Math.min(requested, pages - 1));
  return <>
    {children(items.slice(page * count, (page + 1) * count))}
    {pages > 1 && <nav className="page-steps" aria-label={label}>
      <button type="button" aria-label="Previous page" disabled={!page} onClick={() => select(page - 1)}>❮</button>
      <span aria-live="polite">{page + 1} / {pages}</span>
      <button type="button" aria-label="Next page" disabled={page + 1 >= pages} onClick={() => select(page + 1)}>❯</button>
    </nav>}
  </>;
}

// Native dialogs use the physical viewport. The transfer window also uses the
// smaller page size when a portrait phone is turned by the in-game fallback.
const roomy = typeof window !== 'undefined' && window.matchMedia?.('(min-width: 990px) and (min-height: 630px)');
function subscribe(onChange: () => void) {
  if (!roomy) return () => {};
  roomy.addEventListener('change', onChange);
  return () => roomy.removeEventListener('change', onChange);
}
export function useRoomyLayout() {
  return useSyncExternalStore(subscribe, () => Boolean(roomy && roomy.matches), () => false);
}
