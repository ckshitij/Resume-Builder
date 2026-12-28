import { useEffect, useRef, useState } from 'react';
import { AssistantConversation } from '../ai/assistant';
import { type AIConnection, recipient } from '../ai/providers';
import type { AssistantReply } from '../ai/types';
import { withEntryIds } from '../assistant/changes';
import { useAITask } from '../hooks/useAITask';
import type { ResumeData } from '../types/resume';
import { isSampleResume } from '../utils/defaults';
import type { JobPageReader } from '../job/jobPage';
import { DraftReview } from './DraftReview';
import { JobInput } from './JobInput';

interface Props {
  connection: AIConnection;
  data: ResumeData;
  /** Identifies the open resume, so a draft is never applied to a different one. */
  documentKey: number;
  busy: boolean;
  jobDescription: string;
  onJobDescriptionChange: (text: string) => void;
  readJobPage?: JobPageReader;
  onOpenImport: () => void;
  onUpdate: (updater: (prev: ResumeData) => ResumeData) => void;
  onCreate: (title: string, data: ResumeData) => Promise<boolean>;
}

interface Outgoing {
  text: string;
  jobDescription?: string;
}

interface Exchange {
  sent: Outgoing;
  answer: AssistantReply;
  documentKey: number;
}

export function AssistantPanel({
  connection, data, documentKey, busy, jobDescription, onJobDescriptionChange, readJobPage, onOpenImport, onUpdate, onCreate,
}: Props) {
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [pending, setPending] = useState<Outgoing | null>(null);
  const [message, setMessage] = useState('');
  const conversation = useRef(new AssistantConversation());
  const latest = useRef<HTMLDivElement>(null);
  const task = useAITask();

  useEffect(() => {
    latest.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [exchanges.length, pending]);

  const send = async (sent: Outgoing) => {
    setPending(sent);
    await task.run(
      (signal) => conversation.current.send(connection, { ...sent, data }, signal),
      (reply) => {
        const answer = { ...reply, draft: reply.draft && withEntryIds(reply.draft, data) };
        setExchanges((prev) => [...prev, { sent, answer, documentKey }]);
        setMessage('');
      },
    );
    setPending(null);
  };

  const restart = () => {
    task.cancel();
    conversation.current = new AssistantConversation();
    setExchanges([]);
    setMessage('');
    onJobDescriptionChange('');
  };

  const sendMessage = () => {
    if (message.trim() && !task.running) void send({ text: message.trim() });
  };

  const lastDraft = exchanges.reduce((last, e, i) => (e.answer.draft ? i : last), -1);
  const started = exchanges.length > 0 || pending !== null;

  return (
    <div className="editor-shell assistant">
      <div className="editor-shell-header">
        <div>
          <h2>Assistant</h2>
          <p>Builds your resume for a specific job, then refines it with you.</p>
        </div>
        {started && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={restart}>New job</button>
        )}
      </div>

      <div className="editor-shell-body">
        {isSampleResume(data) && (
          <p className="assistant-notice">
            This is still the example resume, so the result would be about Jane Doe.{' '}
            <button type="button" className="btn-text" onClick={onOpenImport}>Import your profile first</button>
          </p>
        )}

        {!started && readJobPage && (
          <div className="job-link">
            <h3>Job link</h3>
            <JobInput readJobPage={readJobPage} onJob={onJobDescriptionChange} label="Job link" submitLabel="Get job" linkOnly />
            <p className="panel-hint">Chrome asks before the page is read. Check the text below, then build.</p>
          </div>
        )}

        {!started && (
          <form onSubmit={(e) => {
            e.preventDefault();
            void send({ text: 'Build my resume for this job.', jobDescription: jobDescription.trim() });
          }}>
            <label className="ai-field">
              Job description
              <textarea
                rows={12}
                value={jobDescription}
                onChange={(e) => onJobDescriptionChange(e.target.value)}
                placeholder="Paste the full job posting"
              />
            </label>
            <button type="submit" className="btn btn-primary" disabled={!jobDescription.trim()}>
              Build my resume for this job
            </button>
            <p className="panel-hint assistant-privacy">
              Sends this and your resume to {recipient(connection)}, without your name, email, phone or links from Contact.
              You review every change.
            </p>
          </form>
        )}

        <div role="log" aria-label="Conversation">
          {exchanges.map((exchange, i) => (
            <div key={i} ref={!pending && i === exchanges.length - 1 ? latest : undefined}>
              <SentMessage sent={exchange.sent} />
              <p className="ai-text assistant-reply">{exchange.answer.reply}</p>
              {exchange.answer.draft && (
                i === lastDraft && exchange.documentKey === documentKey ? (
                  <DraftReview
                    draft={exchange.answer.draft}
                    gaps={exchange.answer.gaps}
                    data={data}
                    busy={busy}
                    onUpdate={onUpdate}
                    onCreate={onCreate}
                  />
                ) : (
                  <p className="panel-hint">
                    {i === lastDraft
                      ? 'This draft was written for a resume that is no longer open.'
                      : 'Replaced by a later draft.'}
                  </p>
                )
              )}
            </div>
          ))}
          {pending && (
            <div ref={latest}>
              <SentMessage sent={pending} />
              <p className="panel-hint">Working on it… this can take a minute.</p>
            </div>
          )}
        </div>

        {task.error && <p className="ai-error" role="alert">{task.error}</p>}

        {started && (
          <form className="assistant-composer" onSubmit={(e) => { e.preventDefault(); sendMessage(); }}>
            <textarea
              rows={2}
              aria-label="Message the assistant"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              placeholder="e.g. Make it shorter, or: at Acme I also ran the Kafka migration"
            />
            {task.running ? (
              <button type="button" className="btn btn-secondary" onClick={task.cancel}>Cancel</button>
            ) : (
              <button type="submit" className="btn btn-primary" disabled={!message.trim()}>Send</button>
            )}
          </form>
        )}
      </div>
    </div>
  );
}

function SentMessage({ sent }: { sent: Outgoing }) {
  return (
    <div className="assistant-sent">
      <p className="ai-text">{sent.text}</p>
      {sent.jobDescription && (
        <details className="ai-before">
          <summary>Job description</summary>
          <p className="ai-text">{sent.jobDescription}</p>
        </details>
      )}
    </div>
  );
}
