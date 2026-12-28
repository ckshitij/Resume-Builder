import { useState } from 'react';
import { useAITask } from '../hooks/useAITask';
import { type JobPageReader, parseJobLink } from '../job/jobPage';

interface Props {
  readJobPage: JobPageReader;
  /** Receives the text of the posting, from the link or pasted as is. */
  onJob: (text: string) => void;
  label: string;
  submitLabel: string;
  linkOnly?: boolean;
}

/** One field that takes a job link, or the description itself. */
export function JobInput({ readJobPage, onJob, label, submitLabel, linkOnly = false }: Props) {
  const [value, setValue] = useState('');
  const task = useAITask();
  const link = parseJobLink(value);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!link) {
      onJob(value.trim());
      return;
    }
    // Called without waiting first: Chrome only shows its access prompt during the click.
    void task.run((signal) => readJobPage(link, signal), (text) => {
      setValue('');
      onJob(text);
    });
  };

  return (
    <form className="job-input" onSubmit={submit}>
      <div className="job-input-row">
        <textarea
          rows={1}
          aria-label={label}
          placeholder={linkOnly ? 'https://company.com/careers/…' : 'Paste a job link or the full description'}
          value={value}
          spellCheck={false}
          disabled={task.running}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
        />
        {task.running ? (
          <button type="button" className="btn btn-accent" onClick={task.cancel}>Reading… Cancel</button>
        ) : (
          <button type="submit" className="btn btn-accent" disabled={linkOnly ? !link : !value.trim()}>{submitLabel}</button>
        )}
      </div>
      {task.error && <p className="ai-error" role="alert">{task.error}</p>}
    </form>
  );
}
