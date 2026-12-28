import type { AIConnection } from './providers';
import type {
  Certification, Education, Experience, Language, PersonalInfo, Project,
} from '../types/resume';

/** Host app's storage for the user's AI connection. Must never write the key to disk unencrypted. */
export interface AIConnectionStore {
  /** locked means a saved connection is waiting for its passphrase. */
  load(): Promise<{ connection: AIConnection | null; locked: boolean }>;
  /** Without a passphrase the connection lasts only until the browser closes. */
  save(connection: AIConnection, passphrase: string | null): Promise<void>;
  unlock(passphrase: string): Promise<AIConnection>;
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

export interface AssistantReply {
  reply: string;
  /** Null when the assistant only answers or asks something. */
  draft: ResumeDraft | null;
  /** Job requirements the resume shows no evidence for. */
  gaps: string[];
}
