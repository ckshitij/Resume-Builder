import { useMemo, useState } from 'react';
import { diffDraft } from '../assistant/changes';
import type { ResumeDraft } from '../ai/types';
import type { ResumeData } from '../types/resume';

interface Props {
  draft: ResumeDraft;
  gaps: string[];
  data: ResumeData;
  busy: boolean;
  onUpdate: (updater: (prev: ResumeData) => ResumeData) => void;
  onCreate: (title: string, data: ResumeData) => Promise<boolean>;
}

export function DraftReview({ draft, gaps, data, busy, onUpdate, onCreate }: Props) {
  const changes = useMemo(() => diffDraft(data, draft), [data, draft]);
  /** Only the choices that differ from each change's default. */
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const selected = changes.filter((c) => toggled[c.id] ?? c.selectedByDefault);
  const applySelected = (base: ResumeData) => selected.reduce((result, c) => c.apply(result), base);

  return (
    <div className="draft-review">
      {changes.length === 0 && <p className="panel-hint">Your resume matches this draft.</p>}
      {changes.map((change) => (
        <div key={change.id} className="draft-change">
          <label className="draft-change-title">
            <input
              type="checkbox"
              checked={toggled[change.id] ?? change.selectedByDefault}
              onChange={(e) => setToggled((prev) => ({ ...prev, [change.id]: e.target.checked }))}
            />
            {change.label}
            {change.factual && <span className="draft-check">Check facts</span>}
          </label>
          {change.after && <p className="ai-text">{change.after}</p>}
          {change.before && (
            <details className="ai-before">
              <summary>Current version</summary>
              <p className="ai-text">{change.before}</p>
            </details>
          )}
        </div>
      ))}

      {gaps.length > 0 && (
        <div className="draft-change">
          <strong className="draft-change-title">The job asks for these, and your resume doesn't show them</strong>
          <ul className="ai-gaps">{gaps.map((gap) => <li key={gap}>{gap}</li>)}</ul>
          <p className="panel-hint">If you have done any of them, tell the assistant where.</p>
        </div>
      )}

      {changes.length > 0 && (
        <div className="draft-actions">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={busy || selected.length === 0}
            onClick={() => void onCreate(draft.title || 'Tailored resume', applySelected(data))}
          >
            Save as new resume
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={selected.length === 0}
            onClick={() => onUpdate(applySelected)}
          >
            Update this resume
          </button>
          <span className="panel-hint">{selected.length} of {changes.length} changes selected</span>
        </div>
      )}
    </div>
  );
}
