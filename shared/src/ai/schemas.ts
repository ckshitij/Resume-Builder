const str = { type: 'string' } as const;
const strings = { type: 'array', items: str } as const;

function object(properties: Record<string, unknown>) {
  return {
    type: 'object',
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  };
}

const list = (properties: Record<string, unknown>) => ({ type: 'array', items: object(properties) });

const experience = {
  company: str, position: str, location: str, startDate: str, endDate: str,
  current: { type: 'boolean' }, companyDescription: str, description: str,
};
const project = { name: str, url: str, description: str, technologies: str };

/** Mirrors ImportedProfile. */
export const PROFILE_SCHEMA = object({
  personalInfo: object({
    fullName: str, email: str, phone: str, location: str,
    website: str, linkedIn: str, github: str, summary: str,
  }),
  experience: list(experience),
  education: list({
    institution: str, degree: str, field: str, location: str,
    startDate: str, endDate: str, gpa: str,
  }),
  skills: strings,
  projects: list(project),
  certifications: list({ name: str, issuer: str, date: str, url: str }),
  languages: list({
    name: str,
    proficiency: { type: 'string', enum: ['Native', 'Fluent', 'Professional', 'Intermediate', 'Basic'] },
  }),
});

/** Mirrors Suggestions. */
export const SUGGESTIONS_SCHEMA = object({ options: strings, question: str });

/** Mirrors AssistantReply. */
export const ASSISTANT_SCHEMA = object({
  reply: str,
  draft: {
    anyOf: [
      object({
        title: str,
        summary: str,
        experience: list({ id: str, ...experience }),
        skills: strings,
        projects: list({ id: str, ...project }),
      }),
      { type: 'null' },
    ],
  },
  gaps: strings,
});
