import { useState } from 'react';
import { suggest } from '../ai/assistant';
import { type AIConnection, freeAIWarning, recipient } from '../ai/providers';
import type { Suggestions, SuggestionTarget } from '../ai/types';
import { useAITask } from '../hooks/useAITask';
import type { ResumeData } from '../types/resume';
import { IconSparkles } from './Icons';
import { RichText } from './RichText';

/** What the section editor needs to offer AI suggestions. */
export interface SectionAI {
  connection: AIConnection | null;
  /** The job on the AI tab, or empty. */
  jobDescription: string;
  /** Takes the user to where the AI is turned on. */
  onConnect: () => void;
  onAnswer: () => void;
}

interface Props {
  ai: SectionAI;
  data: ResumeData;
  target: SuggestionTarget;
  /** The current text. */
  value: string;
  /** Replaces the text, or for skills adds one. */
  onUse: (text: string) => void;
}

const PLACEHOLDERS: Record<SuggestionTarget['kind'], string> = {
  summary: 'Optional: what should it say about you? Rough words are fine',
  skills: 'Optional: tools and skills you have used',
  experience: 'Optional: what did you do here, and what came of it? Rough notes are fine',
  project: 'Optional: what did you build, and who used it?',
  custom: 'Optional: what should this section say?',
};

export function SuggestButton({ ai, data, target, value, onUse }: Props) {
  const [result, setResult] = useState<Suggestions | null>(null);
  const [note, setNote] = useState('');
  /** Everything the user has told the AI here, so a later request still knows it. */
  const [notes, setNotes] = useState<string[]>([]);
  const [replaced, setReplaced] = useState<{ before: string; after: string } | null>(null);
  const { run, running, seconds, error, cancel } = useAITask();
  const { connection } = ai;
  const skills = target.kind === 'skills';
  const label = skills ? 'Suggest skills with AI' : 'Improve with AI';

  if (!connection) {
    return (
      <div className="suggest">
        <button type="button" className="btn btn-accent btn-sm" onClick={ai.onConnect}>
          <IconSparkles /> {label}
        </button>
      </div>
    );
  }

  const ask = () => {
    const given = note.trim() ? [...notes, note.trim()] : notes;
    return run(
      (signal) => suggest(connection, {
        target, data, notes: given, previous: result?.options ?? [], jobDescription: ai.jobDescription,
      }, signal),
      (suggestions) => {
        setResult(suggestions);
        setReplaced(null);
        setNotes(given);
        setNote('');
        ai.onAnswer();
      },
    );
  };

  const use = (option: string) => {
    onUse(option);
    if (!skills) setReplaced({ before: value, after: option });
  };

  const has = (skill: string) => data.skills.some((s) => s.toLowerCase() === skill.toLowerCase());
  const options = result?.options.filter((option) => (skills ? !has(option) : option !== value.trim())) ?? [];

  return (
    <div className="suggest">
      {error && <p className="ai-error" role="alert">{error}</p>}
      {result && !running && (
        <div className="suggest-panel" role="region" aria-label="AI suggestions">
          <div className="suggest-head">
            <strong>{skills ? 'Skills to add' : 'Suggestions'}</strong>
            <button type="button" className="btn-text" onClick={() => { setResult(null); setReplaced(null); }}>Close</button>
          </div>
          {replaced && replaced.after === value && (
            <p className="suggest-done" role="status">
              Text replaced.{' '}
              <button type="button" className="btn-text" onClick={() => { onUse(replaced.before); setReplaced(null); }}>Undo</button>
            </p>
          )}
          {skills ? (
            <div className="suggest-skills">
              {options.map((skill) => (
                <button key={skill} type="button" className="btn btn-secondary btn-sm" onClick={() => use(skill)}>+ {skill}</button>
              ))}
            </div>
          ) : options.map((option) => (
            <div key={option} className="suggest-option">
              {target.kind === 'experience' ? (
                <ul>{option.split('\n').filter((line) => line.trim()).map((line, i) => <li key={i}><RichText text={line} /></li>)}</ul>
              ) : <p><RichText text={option} /></p>}
              <button type="button" className="btn btn-primary btn-sm" onClick={() => use(option)}>Use this</button>
            </div>
          ))}
          {options.length === 0 && !replaced && (
            <p className="panel-hint">{skills ? 'Your resume mentions no other skills. Type the tools you use below, and click Update.' : 'There is not enough here to write from yet. Tell the AI a few facts below, in rough words.'}</p>
          )}
          {result.question && <p className="suggest-question">{result.question}</p>}
        </div>
      )}
      <div className="suggest-note">
        <textarea
          rows={2}
          aria-label="Your input for the AI"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            if (note.trim() && !running) void ask();
          }}
          placeholder={result ? 'Add a fact, or ask for a change' : PLACEHOLDERS[target.kind]}
        />
        <button type="button" className={`btn btn-sm ${running || result ? 'btn-secondary' : 'btn-accent'}`} onClick={running ? cancel : () => void ask()}>
          <IconSparkles /> {running ? `Writing… ${seconds}s · Cancel` : result ? (note.trim() ? 'Update' : 'Try again') : label}
        </button>
      </div>
      {running && seconds >= 10 && connection.provider === 'free' && (
        <p className="panel-hint" role="status">Free models can be busy. If one doesn't answer, another is tried automatically.</p>
      )}
      {(running || result) && (
        <p className="panel-hint">
          {ai.jobDescription.trim() && 'Aimed at the job description on the AI tab. '}
          Your resume is sent to {recipient(connection)} without the details in Contact.{freeAIWarning(connection)}
        </p>
      )}
    </div>
  );
}
