import { PanelTabs } from './PanelLayout';
import { useEffect, useRef, useState } from 'react';
import { MATCH_DIFFICULTIES } from '../engine/difficulty';
import type { MatchDifficulty } from '../engine/types';
import type { AudioVolumes, GameSettings } from '../gameSettings';
import './gameOptions.css';

interface GameOptionsProps {
  fullscreen?: () => void;
  expanded?: boolean;
  notice?: string;
  settings: GameSettings;
  musicMuted: boolean;
  sfxMuted: boolean;
  onChange: (settings: Partial<GameSettings>) => void;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
  onClose: () => void;
}

const volumeControls: Array<[keyof AudioVolumes, string]> = [
  ['musicVolume', 'Menu music'],
  ['crowdVolume', 'Stadium crowd'],
  ['effectsVolume', 'Sound effects'],
];

export function GameOptions({ settings, musicMuted, sfxMuted, onChange, onToggleMusic, onToggleSfx, onClose, fullscreen, expanded, notice }: GameOptionsProps) {
  const [page, setPage] = useState<'touch' | 'audio' | 'game'>('audio');
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  const change = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) =>
    onChange({ [key]: value });

  return (
    <dialog className="game-options settings-dialog" data-view={page} ref={dialog} aria-labelledby="options-title" onCancel={onClose}>
      <div className="game-options-head">
        <h2 id="options-title">Game Options</h2>
        {fullscreen && <button className="ghost-btn compact-btn" type="button" onClick={fullscreen}>
          {expanded ? 'Exit Fullscreen' : 'Fullscreen'}
        </button>}
        <button className="ghost-btn compact-btn" type="button" onClick={onClose}>Done</button>
      </div>
      {notice && <div role="status">{notice}</div>}
      <PanelTabs label="Game options" active={page} onChange={setPage}
        options={[['touch', 'Touch'], ['audio', 'Audio'], ['game', 'Gameplay']]} />
      <fieldset>
        <legend>Touch controls</legend>
        <label>
          Joystick side
          <select value={settings.moveSide} onChange={event => change('moveSide', event.target.value as GameSettings['moveSide'])}>
            <option value="left">Left</option>
            <option value="right">Right</option>
          </select>
        </label>
        <label>
          Joystick sensitivity
          <select value={settings.sensitivity} onChange={event => change('sensitivity', event.target.value as GameSettings['sensitivity'])}>
            <option value="low">Low</option>
            <option value="normal">Normal</option>
            <option value="high">High</option>
          </select>
        </label>
        <label>
          Vibrate on shots
          <input type="checkbox" checked={settings.vibration} onChange={event => change('vibration', event.target.checked)} />
        </label>
      </fieldset>
      <fieldset>
        <legend>Audio</legend>
        {volumeControls.map(([key, label]) => (
          <div className="audio-volume-row" key={key}>
            <label htmlFor={key}>{label}</label>
            <input id={key} type="range" min={0} max={100} value={settings[key]}
              aria-valuetext={`${settings[key]}%`}
              onChange={event => change(key, event.currentTarget.valueAsNumber)} />
            <output htmlFor={key}>{settings[key]}%</output>
          </div>
        ))}
        <div className="audio-mute-toggles">
          <label>
            Mute music
            <input type="checkbox" checked={musicMuted} onChange={onToggleMusic} />
          </label>
          <label>
            Mute game sound
            <input type="checkbox" checked={sfxMuted} onChange={onToggleSfx} />
          </label>
        </div>
      </fieldset>
      <fieldset>
        <legend>Display &amp; difficulty</legend>
        <label>
          Graphics
          <select value={settings.graphics} onChange={event => change('graphics', event.target.value as GameSettings['graphics'])}>
            <option value="full">Full</option>
            <option value="lite">Lite</option>
          </select>
        </label>
        <p>{settings.graphics === 'lite' ? '30 fps cap, fewer effects.' : 'Up to 60 fps. Detail adjusts to keep play smooth.'}</p>
        <label>
          Match difficulty
          <select value={settings.difficulty} onChange={event => change('difficulty', event.target.value as MatchDifficulty)}>
            {(Object.keys(MATCH_DIFFICULTIES) as MatchDifficulty[]).map(level =>
              <option key={level} value={level}>{MATCH_DIFFICULTIES[level].label}</option>)}
          </select>
        </label>
        <p>{MATCH_DIFFICULTIES[settings.difficulty].help} From the next match.</p>
      </fieldset>
    </dialog>
  );
}
