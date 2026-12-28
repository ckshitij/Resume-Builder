import { useCallback, useState } from 'react';
import { parseProfile } from '../ai/assistant';
import type { AIConnection } from '../ai/providers';
import type { ImportedProfile, ProfileSource } from '../ai/types';
import { readDataExport } from '../linkedin/dataExport';
import { readProfilePdf } from '../linkedin/profilePdf';
import { hasProfileContent } from '../utils/importProfile';
import { useAITask } from './useAITask';

const MAX_PDF_BYTES = 10 * 1024 * 1024;

const IMAGE_ONLY = 'This PDF is a picture of your profile, so its text can\'t be read. That happens with Print, then Save as PDF. '
  + 'Use Save to PDF on LinkedIn instead. If the PDF opens in a tab, click its download icon, not print.';
const UNKNOWN_LAYOUT = "This PDF doesn't match LinkedIn's English profile layout. Try LinkedIn's data archive (ZIP) instead.";

const checked = (profile: ImportedProfile) => {
  if (!hasProfileContent(profile)) throw new Error('No profile details were found in that source.');
  return profile;
};

/** Reads a profile from files or text. Nothing goes to AI unless readWithAI is called. */
export function useProfileImport(connection: AIConnection | null) {
  /** A profile that has been read and is waiting to become a resume. */
  const [profile, setProfile] = useState<ImportedProfile | null>(null);
  /** A PDF that only AI can read. The user has to agree before it is sent. */
  const [unreadPdf, setUnreadPdf] = useState<File | null>(null);
  /** The last PDF read on this device, so AI can be offered if something is missing. */
  const [localPdf, setLocalPdf] = useState<File | null>(null);
  const { run, running, error, cancel } = useAITask();

  const readFiles = (files: File[]) => {
    if (files.length === 0) return;
    setUnreadPdf(null);
    setLocalPdf(null);
    const pdf = files.find((f) => f.name.toLowerCase().endsWith('.pdf'));
    void run(async () => {
      if (!pdf) return checked(await readDataExport(files));
      if (pdf.size > MAX_PDF_BYTES) throw new Error('This PDF is larger than 10 MB.');
      const { profile: local, imageOnly } = await readProfilePdf(pdf);
      // Only Claude is sent the PDF itself; other services get its text, and here there is none.
      if (imageOnly && connection?.provider !== 'anthropic') throw new Error(IMAGE_ONLY);
      if (!local && !connection) throw new Error(UNKNOWN_LAYOUT);
      return local && checked(local);
    }, (result) => {
      if (result) {
        setProfile(result);
        setLocalPdf(pdf ?? null);
      } else {
        setUnreadPdf(pdf ?? null);
      }
    });
  };

  const readWithAI = (source: ProfileSource) => {
    if (!connection) return;
    void run(async (signal) => checked(await parseProfile(connection, source, signal)), (result) => {
      setUnreadPdf(null);
      setLocalPdf(null);
      setProfile(result);
    });
  };

  const clearProfile = useCallback(() => setProfile(null), []);
  const dismissUnread = useCallback(() => setUnreadPdf(null), []);

  return { profile, clearProfile, unreadPdf, dismissUnread, localPdf, running, error, cancel, readFiles, readWithAI };
}

export type ProfileImport = ReturnType<typeof useProfileImport>;
