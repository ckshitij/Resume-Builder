import { useState } from 'react';
import { type AIConnection, freeAIWarning, recipient } from '../ai/providers';
import type { ProfileImport } from '../hooks/useProfileImport';
import { ImportStatus } from './ImportStatus';
import { ProfileFileButton } from './ProfileFileButton';
import { IconLinkedIn } from './SocialIcons';

interface Props {
  source: ProfileImport;
  /** Without one, everything here still works except non-LinkedIn PDFs and pasted text. */
  connection: AIConnection | null;
  onFiles: (files: File[]) => void;
  onContinueWithLinkedIn: () => void;
  /** False while the LinkedIn guide shows the same status. */
  showStatus: boolean;
}

export function ImportPanel({ source, connection, onFiles, onContinueWithLinkedIn, showStatus }: Props) {
  const [text, setText] = useState('');
  const { running, localPdf } = source;

  return (
    <div>
      <div className="ai-block">
        <h3>Import from LinkedIn</h3>
        <button type="button" className="btn btn-linkedin" onClick={onContinueWithLinkedIn}>
          <IconLinkedIn size={16} /> Continue with LinkedIn
        </button>
        <p className="panel-hint">Already have the PDF? Drop it anywhere on this page, or choose it.</p>
        <ProfileFileButton className="btn btn-secondary btn-sm" disabled={running} onFiles={onFiles}>Choose file</ProfileFileButton>
        <p className="panel-hint">Files are read on this device. Importing always creates a new resume.</p>
        <details className="ai-before">
          <summary>Need all your skills and projects?</summary>
          LinkedIn's PDF lists only your top skills and no projects. For everything, request your archive in{' '}
          <a href="https://www.linkedin.com/mypreferences/d/download-my-data" target="_blank" rel="noopener noreferrer">
            LinkedIn's data settings
          </a>{' '}
          and choose the ZIP here. It is also read on this device.
        </details>
      </div>

      {showStatus && <ImportStatus source={source} connection={connection} />}

      {localPdf && connection && !running && (
        <p className="panel-hint">
          Something missing from your import?{' '}
          <button type="button" className="btn-text" onClick={() => source.readWithAI({ kind: 'pdf', file: localPdf })}>
            Read it again with AI
          </button>{' '}
          (sends the PDF to {recipient(connection)}, including your contact details, and creates another resume.{freeAIWarning(connection)})
        </p>
      )}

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
            disabled={!text.trim() || running}
            onClick={() => source.readWithAI({ kind: 'text', text })}
          >
            Read text
          </button>
          <p className="panel-hint">Sent to {recipient(connection)}, including any contact details in it.{freeAIWarning(connection)}</p>
        </details>
      )}
    </div>
  );
}
