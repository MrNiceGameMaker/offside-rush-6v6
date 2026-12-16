import { useCallback, useEffect, useState } from 'react';

const portalOrigin = 'https://games.addforcestudio.com';
const channel = 'goal-giant:fullscreen';
type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element;
  webkitExitFullscreen?: () => void;
};

// The AddForce player can own fullscreen while the game is in a cross-origin frame.
export function useGameFullscreen() {
  const [hostExpanded, setHostExpanded] = useState<boolean | null>(null);
  const [native, setNative] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    const doc = document as FullscreenDocument;
    const sync = () => setNative(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    const receive = (event: MessageEvent) => {
      if (window.parent === window || event.source !== window.parent || event.origin !== portalOrigin) return;
      if (event.data?.type === channel && typeof event.data.expanded === 'boolean') {
        setHostExpanded(event.data.expanded);
      }
    };
    sync();
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    window.addEventListener('message', receive);
    if (window.parent !== window) window.parent.postMessage({ type: channel, action: 'status' }, portalOrigin);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
      window.removeEventListener('message', receive);
    };
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const toggle = useCallback(async () => {
    setNotice('');
    if (hostExpanded !== null) {
      window.parent.postMessage({ type: channel, action: 'toggle' }, portalOrigin);
      return;
    }
    const doc = document as FullscreenDocument;
    const root = doc.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
    try {
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        await (doc.exitFullscreen || doc.webkitExitFullscreen)?.call(doc);
        return;
      }
      const enter = root.requestFullscreen || root.webkitRequestFullscreen;
      if (window.matchMedia('(display-mode: standalone)').matches ||
          (navigator as Navigator & { standalone?: boolean }).standalone) {
        setNotice('Already using the full app window.');
      } else if (enter) {
        await enter.call(root, { navigationUI: 'hide' });
      } else {
        setNotice('Full screen unavailable. Hide the browser toolbar for more space.');
      }
    } catch {
      setNotice('Full screen blocked. Try opening the game in your browser.');
    }
    try {
      const orientation = screen.orientation as ScreenOrientation & { lock?: (mode: string) => Promise<void> };
      await orientation?.lock?.('landscape');
    } catch { /* The rotation prompt stays visible until the viewport is wide. */ }
  }, [hostExpanded]);
  return { isFullscreen: hostExpanded ?? native, toggle, notice };
}
