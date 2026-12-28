import { useRef, useState } from 'react';
import { parseProfile } from '../ai/assistant';
import { type AIConnection, recipient } from '../ai/providers';
import type { ImportedProfile, ProfileSource } from '../ai/types';
import { useAITask } from '../hooks/useAITask';
import { readDataExport } from '../linkedin/dataExport';
import { readProfilePdf } from '../linkedin/profilePdf';
import { hasProfileContent } from '../utils/importProfile';
import { IconLinkedIn } from './SocialIcons';

interface Props {
  /** Without one, everything here still works except non-LinkedIn PDFs and pasted text. */
  connection: AIConnection | null;
  /** True while a save is in progress. */
  busy: boolean;
  onImport: (profile: ImportedProfile) => Promise<boolean>;
}

const MAX_PDF_BYTES = 10 * 1024 * 1024;

export function ImportPanel({ connection, busy, onImport }: Props) {
  const [text, setText] = useState('');
  const [profile, setProfile] = useState<ImportedProfile | null>(null);
  /** Set when the PDF was read on this device, so AI can be offered instead. */
  const [localPdf, setLocalPdf] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const task = useAITask();

  const read = (load: (signal: AbortSignal) => Promise<ImportedProfile>) => {
    setProfile(null);
    setLocalPdf(null);
    task.run(async (signal) => {
      const result = await load(signal);
      if (!hasProfileContent(result)) throw new Error('No profile details were found in that source.');
      return result;
    }, setProfile);
  };

  const readWithAI = async (source: ProfileSource, signal: AbortSignal) => {
    if (!connection) {
      throw new Error("This PDF doesn't match LinkedIn's English profile layout. Try LinkedIn's data archive (ZIP) instead.");
    }
    return parseProfile(connection, source, signal);
  };

  const handleFiles = (files: File[]) => {
    if (files.length === 0) return;
    const pdf = files.find((f) => f.name.toLowerCase().endsWith('.pdf'));
    read(async (signal) => {
      if (!pdf) return readDataExport(files);
      if (pdf.size > MAX_PDF_BYTES) throw new Error('This PDF is larger than 10 MB.');
      const local = await readProfilePdf(pdf);
      if (local && !signal.aborted) setLocalPdf(pdf);
      return local ?? readWithAI({ kind: 'pdf', file: pdf }, signal);
    });
  };

  const confirm = async () => {
    if (!profile) return;
    setImporting(true);
    const imported = await onImport(profile);
    setImporting(false);
    if (imported) {
      setProfile(null);
      setText('');
      setLocalPdf(null);
    }
  };

  return (
    <div>
      <div
        className={`ai-block ${dragging ? 'import-dragging' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!task.running) handleFiles([...e.dataTransfer.files]);
        }}
      >
        <h3>Import from LinkedIn</h3>
        <a className="btn btn-linkedin" href="https://www.linkedin.com/in/me/" target="_blank" rel="noopener noreferrer">
          <IconLinkedIn size={16} /> Open my LinkedIn profile
        </a>
        <ol className="import-steps">
          <li>Under your name, choose <strong>Resources</strong> or <strong>More</strong>, then <strong>Save to PDF</strong>.</li>
          <li>Drop the PDF here, or choose it.</li>
        </ol>
        <input
          ref={fileInput}
          type="file"
          hidden
          multiple
          accept=".pdf,.zip,.csv"
          onChange={(e) => {
            handleFiles([...(e.target.files ?? [])]);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={task.running}
          onClick={() => fileInput.current?.click()}
        >
          Choose file
        </button>
        <p className="panel-hint">
          LinkedIn PDFs in English are read on this device.
          {connection && ` Any other PDF is sent to ${recipient(connection)} to be read by AI.`}
        </p>
        <details className="ai-before">
          <summary>Need all your skills and projects?</summary>
          LinkedIn's PDF lists only your top skills and no projects. For everything, request your archive in{' '}
          <a href="https://www.linkedin.com/mypreferences/d/download-my-data" target="_blank" rel="noopener noreferrer">
            LinkedIn's data settings
          </a>{' '}
          and choose the ZIP here. It is also read on this device.
        </details>
      </div>

      {connection && (
        <details className="ai-block">
          <summary>Paste an old resume instead</summary>
          <label className="ai-field">
            Resume or profile text
            <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={!text.trim() || task.running}
            onClick={() => read((signal) => readWithAI({ kind: 'text', text }, signal))}
          >
            Read text
          </button>
          <p className="panel-hint">Sent to {recipient(connection)}, including any contact details in it.</p>
        </details>
      )}

      {task.running && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={task.cancel}>Reading… Cancel</button>
      )}
      {task.error && <p className="ai-error" role="alert">{task.error}</p>}

      {profile && (
        <div className="ai-block" role="status">
          <h4>{profile.personalInfo.fullName || 'Profile found'}</h4>
          <ul className="ai-gaps">
            {profile.experience.map((e, i) => (
              <li key={i}>{[e.position, e.company].filter(Boolean).join(' · ')}</li>
            ))}
          </ul>
          <p className="panel-hint">
            {profile.experience.length} roles, {profile.education.length} education entries, {profile.skills.length} skills,{' '}
            {profile.projects.length} projects, {profile.certifications.length} certifications
          </p>
          <button type="button" className="btn btn-primary btn-sm" disabled={busy || importing} onClick={confirm}>
            Create new resume
          </button>
          <p className="panel-hint">Your current resume is saved first and stays in the Saved tab.</p>
          {localPdf && connection && (
            <p className="panel-hint">
              Something missing or misplaced?{' '}
              <button type="button" className="btn-text" onClick={() => read((signal) => readWithAI({ kind: 'pdf', file: localPdf }, signal))}>
                Read it with AI
              </button>{' '}
              (sends its contents to {recipient(connection)})
            </p>
          )}
        </div>
      )}
    </div>
  );
}
