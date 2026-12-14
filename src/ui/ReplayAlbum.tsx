import { internationalArenaTheme } from '../engine/arenaTheme';
import { PagedList, useRoomyLayout } from './PanelLayout';
import { useEffect, useRef, useState } from 'react';
import { REPLAY_ALBUM_LIMIT, REPLAY_LABELS, type CareerReplay } from '../career/replayAlbum';
import { COMPETITION_NAMES } from '../career/rivalry';
import { createMatchState } from '../engine/matchEngine';
import { applyReplaySample, replayLength } from '../engine/replayArchive';
import { renderMatch } from '../render/renderer';
import './careerFeatures.css';

function ClipPlayer({ clip, lite, optionsOpen }: { clip: CareerReplay; lite: boolean; optionsOpen: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const playhead = useRef(0);
  const [playing, setPlaying] = useState(true);
  const [restartCount, setRestartCount] = useState(0);
  const [match] = useState(() => {
    const homeClub = clip.homeClub && { ...clip.homeClub };
    if (homeClub && !homeClub.arenaTheme) {
      // Old clips have a competition, but no stored theme. International cups are played after the previous season.
      if (clip.competition === 'cup') homeClub.arenaTheme = 'arena-cup';
      if (clip.competition === 'champions') homeClub.arenaTheme = 'champions-league';
      if (clip.competition === 'international') homeClub.arenaTheme = internationalArenaTheme(clip.season - 1);
    }
    const state = createMatchState('full', { homeClub, awayClub: clip.awayClub });
    state.players.forEach((player, index) => Object.assign(player, clip.players[index]));
    return state;
  });

  useEffect(() => {
    const node = canvas.current;
    const context = node?.getContext('2d');
    if (!node || !context) return;
    const duration = replayLength(clip);
    const draw = () => {
      const width = node.clientWidth;
      const height = node.clientHeight;
      if (!width || !height) return;
      const ratio = Math.min(devicePixelRatio || 1, lite ? 1 : 1.75);
      const pixelWidth = Math.round(width * ratio);
      const pixelHeight = Math.round(height * ratio);
      if (node.width !== pixelWidth || node.height !== pixelHeight) {
        node.width = pixelWidth;
        node.height = pixelHeight;
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      applyReplaySample(match, clip, playhead.current);
      renderMatch(context, width, height, match, match, undefined, lite);
    };
    draw();
    const resize = new ResizeObserver(draw);
    resize.observe(node);
    let frame = 0;
    let last = performance.now();
    const advance = (now: number) => {
      if (lite && now - last < 32.5) {
        frame = requestAnimationFrame(advance);
        return;
      }
      playhead.current = Math.min(duration, playhead.current + now - last);
      last = now;
      draw();
      if (playhead.current < duration) frame = requestAnimationFrame(advance);
      else setPlaying(false);
    };
    if (playing && !optionsOpen) frame = requestAnimationFrame(advance);
    return () => {
      resize.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [clip, lite, match, optionsOpen, playing, restartCount]);

  const restart = () => {
    playhead.current = 0;
    setPlaying(true);
    setRestartCount(count => count + 1);
  };
  return (
    <div className="replay-player">
      <canvas ref={canvas} aria-label={`Match replay of ${clip.scorer}’s goal`} />
      <div className="replay-controls">
        <button className="ghost-btn compact-btn" type="button"
          onClick={() => playhead.current >= replayLength(clip) ? restart() : setPlaying(!playing)}>
          {playing ? 'Pause replay' : 'Play replay'}
        </button>
        <button className="secondary-btn compact-btn" type="button" onClick={restart}>Replay again</button>
      </div>
    </div>
  );
}

export default function ReplayAlbum({ clips, lite, optionsOpen, onClose, onOpenSettings, onRemove }: {
  clips: CareerReplay[];
  lite: boolean;
  optionsOpen: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
  onRemove: (id: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const roomy = useRoomyLayout();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = clips.find(clip => clip.id === selectedId);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  return (
    <dialog ref={dialog} className="game-options replay-album" aria-labelledby="replay-album-title" onCancel={onClose}>
      <div className="game-options-head">
        <h2 id="replay-album-title">Replay Album</h2>
        <div className="game-options-head-actions">
          <button className="ghost-btn compact-btn" type="button" onClick={onOpenSettings}>Options</button>
          <button className="ghost-btn compact-btn" type="button" onClick={onClose}>Done</button>
        </div>
      </div>
      {selected ? (
        <>
          <div className="replay-clip-head">
            <button className="ghost-btn compact-btn" type="button" onClick={() => setSelectedId(null)}>← All replays</button>
            <strong>{REPLAY_LABELS[selected.kind]}{selected.winner ? ' · Match Winner' : ''}</strong>
            <span>{selected.homeClub?.short ?? 'HOME'} {selected.score[0]}–{selected.score[1]} {selected.awayClub?.short ?? 'AWAY'}</span>
          </div>
          <ClipPlayer key={selected.id} clip={selected} lite={lite} optionsOpen={optionsOpen} />
        </>
      ) : clips.length ? (
        <PagedList label="Replays" items={clips} count={roomy ? 6 : 2}>
          {page => <div className="replay-grid">
          {page.map(clip => (
            <article className="replay-card" key={clip.id}>
              <span>{COMPETITION_NAMES[clip.competition]} · Season {clip.season}</span>
              <h3>{REPLAY_LABELS[clip.kind]}{clip.winner ? ' · Winner' : ''}</h3>
              <p>{clip.scorer} · {clip.score[0]}–{clip.score[1]} vs {clip.awayClub?.name ?? 'Away'}</p>
              <div className="replay-controls">
                <button className="secondary-btn compact-btn" type="button" onClick={() => setSelectedId(clip.id)}>
                  ▶ Watch
                </button>
                <button className="ghost-btn compact-btn" type="button" aria-label={`Remove ${REPLAY_LABELS[clip.kind]} by ${clip.scorer}`}
                  onClick={() => { if (window.confirm('Remove this highlight from the album?')) onRemove(clip.id); }}>
                  Remove
                </button>
              </div>
            </article>
          ))}
        </div>}
        </PagedList>
      ) : (
        <p className="replay-empty">Score with your team in a career match to start your album. Up to {REPLAY_ALBUM_LIMIT} highlights are saved after full time.</p>
      )}
    </dialog>
  );
}
