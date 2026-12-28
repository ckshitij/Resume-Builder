import { type AIConnection, freeAIWarning, recipient } from '../ai/providers';
import type { ProfileImport } from '../hooks/useProfileImport';

/** Progress, errors, and the question asked before a PDF is sent to AI. */
export function ImportStatus({ source, connection }: { source: ProfileImport; connection: AIConnection | null }) {
  const { running, error, unreadPdf } = source;
  return (
    <>
      {running && <button type="button" className="btn btn-secondary btn-sm" onClick={source.cancel}>Reading… Cancel</button>}
      {error && <p className="ai-error" role="alert">{error}</p>}
      {unreadPdf && connection && !running && (
        <div className="assistant-notice" role="alert">
          <p>"{unreadPdf.name}" can't be read on this device. Save to PDF on LinkedIn gives a file that can. Or AI can read this one, which sends the whole file, including contact details, to {recipient(connection)}.{freeAIWarning(connection)}</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => source.readWithAI({ kind: 'pdf', file: unreadPdf })}>
            Read it with AI
          </button>{' '}
          <button type="button" className="btn btn-secondary btn-sm" onClick={source.dismissUnread}>Don't send</button>
        </div>
      )}
    </>
  );
}
