import type { JobPageReader } from '../job/jobPage';
import { JobInput } from './JobInput';
import { IconLinkedIn } from './SocialIcons';

interface Props {
  readJobPage: JobPageReader;
  onJob: (text: string) => void;
  onContinueWithLinkedIn: () => void;
  onDismiss: () => void;
}

export function QuickStart({ readJobPage, onJob, onContinueWithLinkedIn, onDismiss }: Props) {
  return (
    <section className="quick-start" aria-labelledby="quick-start-title">
      <button type="button" className="quick-start-close" aria-label="Hide this" onClick={onDismiss}>×</button>
      <h2 id="quick-start-title">Have a job in mind?</h2>
      <p>Share the link and get a resume written for it. Free AI, no card needed.</p>
      <JobInput readJobPage={readJobPage} onJob={onJob} label="Job link or posting" submitLabel="Create resume" />
      <div className="quick-start-more">
        <span>New here?</span>
        <button type="button" className="btn btn-linkedin btn-sm" onClick={onContinueWithLinkedIn}>
          <IconLinkedIn size={14} /> Continue with LinkedIn
        </button>
        <span>No AI needed</span>
      </div>
    </section>
  );
}
