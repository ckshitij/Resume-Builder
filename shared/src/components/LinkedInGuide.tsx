import { useEffect, useRef } from 'react';
import type { AIConnection } from '../ai/providers';
import type { ProfileImport } from '../hooks/useProfileImport';
import { ImportStatus } from './ImportStatus';
import { ProfileFileButton } from './ProfileFileButton';
import { IconLinkedIn } from './SocialIcons';

interface Props {
  source: ProfileImport;
  connection: AIConnection | null;
  onFiles: (files: File[]) => void;
  onShowLinkedIn: () => void;
  onClose: () => void;
}

/** Sits in the left half of the app, beside the LinkedIn window. */
export function LinkedInGuide({ source, connection, onFiles, onShowLinkedIn, onClose }: Props) {
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    card.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="linkedin-guide">
      <div className="linkedin-guide-card" role="dialog" aria-modal="true" aria-labelledby="linkedin-guide-title" tabIndex={-1} ref={card}>
        <button type="button" className="quick-start-close" aria-label="Close" onClick={onClose}>×</button>
        <span className="linkedin-guide-logo"><IconLinkedIn size={26} /></span>
        <h2 id="linkedin-guide-title">Bring in your profile</h2>
        <ol>
          <li>Log in to LinkedIn in the window beside this one, if it asks.</li>
          <li>Under your name, click <strong>More</strong> or <strong>Resources</strong>, then <strong>Save to PDF</strong>. If the PDF opens in a tab, click its download icon, not print.</li>
          <li>Drag the PDF onto this page. Your resume opens straight away.</li>
        </ol>
        <div className="linkedin-guide-drop">
          <span>Drop the PDF here</span>
          <ProfileFileButton className="btn btn-accent" disabled={source.running} onFiles={onFiles}>
            Choose from Downloads
          </ProfileFileButton>
        </div>
        <ImportStatus source={source} connection={connection} />
        <p className="panel-hint">
          Your login stays with LinkedIn. The PDF is read on this device.{' '}
          <button type="button" className="btn-text" onClick={onShowLinkedIn}>Show the LinkedIn window</button>
        </p>
      </div>
    </div>
  );
}
