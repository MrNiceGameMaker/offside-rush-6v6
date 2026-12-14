import { type FormEvent, useEffect, useRef, useState } from 'react';
import { getClub } from '../career/clubs';
import { decodeCareerSave, encodeCareerSave } from '../career/saveCodes';
import type { CareerState } from '../career/types';
import './careerSaveTransfer.css';

export function CareerSaveExport({ career, onImport }: { career: CareerState; onImport: () => void }) {
  const [encoded, setEncoded] = useState<{ career: CareerState; code: string }>();
  const [manualCopy, setManualCopy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const code = encoded?.career === career ? encoded.code : '';

  useEffect(() => {
    let cancelled = false;
    setFeedback('');
    setManualCopy(false);
    encodeCareerSave(career).then(
      code => { if (!cancelled) setEncoded({ career, code }); },
      () => { if (!cancelled) setFeedback('Could not create a save code for this career.'); },
    );
    return () => { cancelled = true; };
  }, [career]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setManualCopy(false);
      setFeedback('Save code copied.');
    } catch {
      setManualCopy(true);
      setFeedback('Select and copy the code below.');
    }
  };

  return (
    <section className="career-card career-save-card" aria-labelledby="career-save-heading">
      <h3 id="career-save-heading">Career Save Code</h3>
      <p>Copy your career to move it between devices.</p>
      <div className="save-code-actions">
        <button type="button" className="primary-btn compact-btn" disabled={!code} onClick={copy}>
          Copy Save Code
        </button>
        <button type="button" className="secondary-btn compact-btn" onClick={onImport}>
          Import Save Code
        </button>
      </div>
      {feedback && <p role="status">{feedback}</p>}
      {manualCopy && code && (
        <textarea className="save-code-input" aria-label="Save code to copy" readOnly value={code}
          onFocus={event => event.currentTarget.select()} rows={3} />
      )}
    </section>
  );
}

interface ImportProps {
  hasCareer: boolean;
  onImport: (career: CareerState) => boolean;
  onClose: () => void;
  onOpenSettings: () => void;
}

export function CareerSaveImport({ hasCareer, onImport, onClose, onOpenSettings }: ImportProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [code, setCode] = useState('');
  const [preview, setPreview] = useState<CareerState>();
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  const changeCode = (value: string) => {
    setCode(value);
    setPreview(undefined);
    setError('');
  };

  const paste = async () => {
    setReading(true);
    try {
      changeCode(await navigator.clipboard.readText());
    } catch {
      setError('Paste the code directly into the box.');
    } finally {
      setReading(false);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (reading) return;
    if (preview) {
      if (onImport(preview)) onClose();
      else setError('The browser could not save this career. Check that local storage is available.');
      return;
    }

    setReading(true);
    setError('');
    try {
      setPreview(await decodeCareerSave(code));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not read the save code.');
    } finally {
      setReading(false);
    }
  };

  return (
    <dialog ref={dialog} className="save-code-dialog" aria-labelledby="save-import-heading"
      onCancel={event => { event.preventDefault(); onClose(); }}>
      <form onSubmit={submit}>
        <div className="game-options-head">
          <h2 id="save-import-heading">Import Save Code</h2>
          <button className="ghost-btn compact-btn" type="button" onClick={onOpenSettings}>Options</button>
        </div>
        {!preview ? (
          <>
            <label htmlFor="paste-save-code">Paste the code from your other device</label>
            <textarea id="paste-save-code" className="save-code-input" rows={4} value={code}
              spellCheck={false} autoComplete="off" autoCapitalize="off" disabled={reading}
              onChange={event => changeCode(event.currentTarget.value)} />
          </>
        ) : (
          <div className="save-code-preview">
            <strong><bdi>{preview.profile.name}</bdi></strong>
            <span>{getClub(preview.clubId).name} · Season {preview.season} · Round {preview.currentRound}</span>
            {hasCareer && <p>Loading this code replaces the career saved on this device.</p>}
          </div>
        )}
        {error && <p className="save-code-error" role="alert">{error}</p>}
        <div className="save-code-actions">
          {!preview && typeof navigator.clipboard?.readText === 'function' && (
            <button type="button" className="secondary-btn compact-btn" disabled={reading} onClick={paste}>
              Paste
            </button>
          )}
          {preview && (
            <button type="button" className="secondary-btn compact-btn" onClick={() => {
              setPreview(undefined);
              setError('');
            }}>Edit Code</button>
          )}
          <button type="button" className="ghost-btn compact-btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="manga-cta-btn compact-btn" disabled={reading || !code.trim()}>
            {preview ? (hasCareer ? 'Replace Career' : 'Load Career') : (reading ? 'Checking…' : 'Check code')}
          </button>
        </div>
      </form>
    </dialog>
  );
}
