import type { JobPageReader } from '../job/jobPage';
import { JobInput } from './JobInput';
import { IconLinkedIn } from './SocialIcons';

interface Props {
  readJobPage: JobPageReader;
  onJob: (text: string) => void;
  onOpenImport: () => void;
  onDismiss: () => void;
}

export function QuickStart({ readJobPage, onJob, onOpenImport, onDismiss }: Props) {
  return (
    <section className="quick-start" aria-labelledby="quick-start-title">
      <button type="button" className="quick-start-close" aria-label="Hide this" onClick={onDismiss}>×</button>
      <h2 id="quick-start-title">Have a job in mind?</h2>
      <p>Share the link and get a resume written for it. Uses AI with your own key.</p>
      <JobInput readJobPage={readJobPage} onJob={onJob} label="Job link or posting" submitLabel="Create resume" />
      <div className="quick-start-more">
        <span>New here?</span>
        <button type="button" className="btn btn-linkedin btn-sm" onClick={onOpenImport}>
          <IconLinkedIn size={14} /> Start from LinkedIn
        </button>
        <span>No AI needed</span>
      </div>
    </section>
  );
}
