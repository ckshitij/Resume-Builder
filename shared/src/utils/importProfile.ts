import { v4 as uuid } from 'uuid';
import type { ImportedProfile } from '../ai/types';
import type { Customization, ResumeData, SectionType } from '../types/resume';
import { defaultSections } from './defaults';

const withIds = <T extends object>(items: T[]) => items.map((item) => ({ ...item, id: uuid() }));

export function hasProfileContent(profile: ImportedProfile): boolean {
  return Boolean(
    profile.personalInfo.fullName || profile.experience.length || profile.education.length,
  );
}

/** Builds a full resume, enabling only the sections that have content. */
export function profileToResume(profile: ImportedProfile, customization: Customization): ResumeData {
  const filled: Partial<Record<SectionType, boolean>> = {
    personal: true,
    summary: Boolean(profile.personalInfo.summary.trim()),
    experience: profile.experience.length > 0,
    education: profile.education.length > 0,
    skills: profile.skills.length > 0,
    projects: profile.projects.length > 0,
    certifications: profile.certifications.length > 0,
    languages: profile.languages.length > 0,
  };
  return {
    personalInfo: profile.personalInfo,
    sections: defaultSections().map((s) => ({ ...s, enabled: filled[s.type] ?? false })),
    experience: withIds(profile.experience),
    education: withIds(profile.education),
    skills: [...new Set(profile.skills)],
    projects: withIds(profile.projects),
    certifications: withIds(profile.certifications),
    languages: withIds(profile.languages),
    customSections: [],
    customization,
  };
}
