import { v4 as uuid } from 'uuid';
import type { ResumeDraft } from '../ai/types';
import type { Experience, Project, ResumeData, SectionType } from '../types/resume';
import { formatDateRange } from '../utils/dateFormat';

/** One difference between the open resume and a draft, which can be applied on its own. */
export interface ResumeChange {
  id: string;
  label: string;
  before: string;
  after: string;
  /** Changes a fact rather than wording, so the owner should check it. */
  factual: boolean;
  selectedByDefault: boolean;
  apply: (data: ResumeData) => ResumeData;
}

/** Gives new entries an id, and drops ids the model made up. */
export function withEntryIds(draft: ResumeDraft, data: ResumeData): ResumeDraft {
  const assign = <T extends { id: string }>(entries: T[], existing: { id: string }[]) =>
    entries.map((e) => (existing.some((x) => x.id === e.id) ? e : { ...e, id: uuid() }));
  return {
    ...draft,
    experience: assign(draft.experience, data.experience),
    projects: assign(draft.projects, data.projects),
  };
}

const roleName = (e: Experience) => [e.position, e.company].filter(Boolean).join(' · ') || 'Role';
const roleFacts = (e: Experience) =>
  [roleName(e), formatDateRange(e.startDate, e.endDate, e.current), e.location, e.companyDescription]
    .filter(Boolean).join('\n');
const projectText = (p: Project) => [p.name, p.url, p.technologies, p.description].filter(Boolean).join('\n');

function showSection(data: ResumeData, type: SectionType): ResumeData {
  return { ...data, sections: data.sections.map((s) => (s.type === type ? { ...s, enabled: true } : s)) };
}

/** Adds an entry where the draft places it, leaving the other entries in order. */
function insert<T extends { id: string }>(entries: T[], entry: T, order: T[]): T[] {
  const following = new Set(order.slice(order.findIndex((e) => e.id === entry.id) + 1).map((e) => e.id));
  const at = entries.findIndex((e) => following.has(e.id));
  return at < 0 ? [...entries, entry] : [...entries.slice(0, at), entry, ...entries.slice(at)];
}

export function diffDraft(data: ResumeData, draft: ResumeDraft): ResumeChange[] {
  const changes: ResumeChange[] = [];
  const add = (change: Omit<ResumeChange, 'factual' | 'selectedByDefault'> & Partial<ResumeChange>) =>
    changes.push({ factual: false, selectedByDefault: true, ...change });

  if (draft.summary !== data.personalInfo.summary) {
    add({
      id: 'summary', label: 'Summary', before: data.personalInfo.summary, after: draft.summary,
      apply: (prev) => showSection(
        { ...prev, personalInfo: { ...prev.personalInfo, summary: draft.summary } }, 'summary',
      ),
    });
  }

  for (const role of draft.experience) {
    const current = data.experience.find((e) => e.id === role.id);
    if (!current) {
      add({
        id: `role-new-${role.id}`, label: `New role: ${roleName(role)}`,
        before: '', after: `${roleFacts(role)}\n${role.description}`, factual: true,
        apply: (prev) => showSection(
          { ...prev, experience: insert(prev.experience, role, draft.experience) }, 'experience',
        ),
      });
      continue;
    }
    const update = (patch: Partial<Experience>) => (prev: ResumeData) => ({
      ...prev, experience: prev.experience.map((e) => (e.id === role.id ? { ...e, ...patch } : e)),
    });
    const { description, ...facts } = role;
    if (roleFacts(current) !== roleFacts(role)) {
      add({
        id: `role-facts-${role.id}`, label: `Role details: ${roleName(current)}`,
        before: roleFacts(current), after: roleFacts(role), factual: true, apply: update(facts),
      });
    }
    if (current.description !== description) {
      add({
        id: `role-text-${role.id}`, label: roleName(current),
        before: current.description, after: description, apply: update({ description }),
      });
    }
  }
  for (const role of data.experience) {
    if (draft.experience.some((e) => e.id === role.id)) continue;
    add({
      id: `role-remove-${role.id}`, label: `Remove role: ${roleName(role)}`,
      before: roleFacts(role), after: '', factual: true, selectedByDefault: false,
      apply: (prev) => ({ ...prev, experience: prev.experience.filter((e) => e.id !== role.id) }),
    });
  }

  if (draft.skills.join('\n') !== data.skills.join('\n')) {
    add({
      id: 'skills', label: 'Skills', before: data.skills.join(', '), after: draft.skills.join(', '),
      apply: (prev) => showSection({ ...prev, skills: [...new Set(draft.skills)] }, 'skills'),
    });
  }

  for (const project of draft.projects) {
    const current = data.projects.find((p) => p.id === project.id);
    if (current && projectText(current) === projectText(project)) continue;
    add({
      id: `project-${project.id}`,
      label: current ? `Project: ${current.name}` : `New project: ${project.name}`,
      before: current ? projectText(current) : '', after: projectText(project),
      factual: !current || current.name !== project.name || current.url !== project.url,
      apply: (prev) => showSection({
        ...prev,
        projects: current
          ? prev.projects.map((p) => (p.id === project.id ? project : p))
          : insert(prev.projects, project, draft.projects),
      }, 'projects'),
    });
  }
  for (const project of data.projects) {
    if (draft.projects.some((p) => p.id === project.id)) continue;
    add({
      id: `project-remove-${project.id}`, label: `Leave out project: ${project.name}`,
      before: projectText(project), after: '',
      apply: (prev) => {
        const projects = prev.projects.filter((p) => p.id !== project.id);
        return {
          ...prev, projects,
          sections: prev.sections.map((s) => (
            s.type === 'projects' && projects.length === 0 ? { ...s, enabled: false } : s
          )),
        };
      },
    });
  }
  return changes;
}
