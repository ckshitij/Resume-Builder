import type { AIConnection } from './providers';
import type {
  Certification, Education, Experience, Language, PersonalInfo, Project,
} from '../types/resume';

/** Host app's storage for the user's AI connection. Must never write the key to disk unencrypted. */
export interface AIConnectionStore {
  /** locked means a saved connection is waiting for its passphrase. */
  load(): Promise<{ connection: AIConnection | null; locked: boolean }>;
  /**
   * Without a passphrase the connection lasts only until the browser closes.
   * The free AI's key is different: it is kept, encrypted, because it can't spend more than its small limit.
   */
  save(connection: AIConnection, passphrase: string | null): Promise<void>;
  unlock(passphrase: string): Promise<AIConnection>;
  /** Removes the current connection. A free sign-in made earlier may then become current again. */
  clear(): Promise<void>;
}

/** Resume content from an outside source, before ids, sections and styling are added. */
export interface ImportedProfile {
  personalInfo: PersonalInfo;
  experience: Omit<Experience, 'id'>[];
  education: Omit<Education, 'id'>[];
  skills: string[];
  projects: Omit<Project, 'id'>[];
  certifications: Omit<Certification, 'id'>[];
  languages: Omit<Language, 'id'>[];
}

export type ProfileSource =
  | { kind: 'pdf'; file: File }
  | { kind: 'text'; text: string };

/** The parts of a resume the assistant may rewrite. An empty id marks a new entry. */
export interface ResumeDraft {
  /** Name for the saved resume, e.g. "Backend Engineer - Acme". */
  title: string;
  summary: string;
  experience: Experience[];
  skills: string[];
  projects: Project[];
}

/** The text a suggestion is for. */
export type SuggestionTarget =
  | { kind: 'summary' }
  | { kind: 'skills' }
  | { kind: 'experience'; id: string }
  | { kind: 'project'; id: string }
  | { kind: 'custom'; title: string; content: string };

export interface Suggestions {
  /** Alternative versions of the text, or for skills the ones to add. */
  options: string[];
  /** A fact that would make the text stronger, asked as a question. May be empty. */
  question: string;
}

export interface AssistantReply {
  reply: string;
  /** Null when the assistant only answers or asks something. */
  draft: ResumeDraft | null;
  /** Job requirements the resume shows no evidence for. */
  gaps: string[];
}
