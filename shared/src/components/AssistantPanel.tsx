import { useEffect, useRef, useState } from 'react';
import { AssistantConversation } from '../ai/assistant';
import { type AIConnection, recipient, freeAIWarning } from '../ai/providers';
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
  /** Called after every answer. */
  onAnswer: () => void;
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

const STARTERS = [
  'Improve my resume',
  'What are the weakest parts of my resume?',
  'Which roles suit my experience?',
];

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function AssistantPanel({
  connection, data, documentKey, busy, jobDescription, onJobDescriptionChange, readJobPage, onAnswer, onOpenImport, onUpdate, onCreate,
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
        onAnswer();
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
    if (!message.trim() || task.running) return;
    // A job entered on the start screen belongs to the first message.
    const job = started ? '' : jobDescription.trim();
    void send({ text: message.trim(), ...(job && { jobDescription: job }) });
  };

  const lastDraft = exchanges.reduce((last, e, i) => (e.answer.draft ? i : last), -1);
  const started = exchanges.length > 0 || pending !== null;

  const rolesWithoutDetail = data.experience.filter((e) => !e.description.trim()).length;

  const composer = (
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
        placeholder={started
            ? 'e.g. Make it shorter, or: at Acme I also ran the Kafka migration'
            : 'Ask anything about your resume, or say what to change'}
      />
      {task.running ? (
        <button type="button" className="btn btn-secondary" onClick={task.cancel}>Cancel</button>
      ) : (
        <button type="submit" className="btn btn-primary" disabled={!message.trim()}>Send</button>
      )}
    </form>
  );

  return (
    <div className="editor-shell assistant">
      <div className="editor-shell-header">
        <div>
          <h2>Assistant</h2>
          <p>Improves your resume, answers questions about it, or builds it for a specific job.</p>
        </div>
        {started && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={restart}>Start over</button>
        )}
      </div>

      <div className="editor-shell-body">
        {isSampleResume(data) && (
          <p className="assistant-notice">
            This is still the example resume, so the result would be about Jane Doe.{' '}
            <button type="button" className="btn-text" onClick={onOpenImport}>Import your profile first</button>
          </p>
        )}

        {!started && (
          <div className="assistant-knows">
            <strong>What the AI knows about you</strong>
            <p>
              Only this resume: {count(data.experience.length, 'role', 'roles')}, {count(data.skills.length, 'skill', 'skills')},{' '}
              {count(data.projects.length, 'project', 'projects')}, {count(data.education.length, 'education entry', 'education entries')}{' '}
              and your summary. Tell it anything that's missing in a message.
            </p>
            <p>It is sent to {recipient(connection)} when you ask something, without your name, email, phone or links from Contact.
              {freeAIWarning(connection)}</p>
            {rolesWithoutDetail > 0 && (
              <p>
                {count(rolesWithoutDetail, 'role has', 'roles have')} no description, so the AI can't use what you did there.
                Add a few points in Sections, or tell it here.
              </p>
            )}
            <div className="assistant-starters">
              {STARTERS.map((text) => (
                <button key={text} type="button" className="btn btn-secondary btn-sm" onClick={() => void send({ text })}>{text}</button>
              ))}
            </div>
          </div>
        )}

        {!started && composer}

        {!started && <h3 className="assistant-or">Or build it for a specific job</h3>}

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
              <p className="panel-hint">Working on it… {task.seconds}s. This can take a minute or two.</p>
            </div>
          )}
        </div>

        {task.error && <p className="ai-error" role="alert">{task.error}</p>}

        {started && composer}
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
