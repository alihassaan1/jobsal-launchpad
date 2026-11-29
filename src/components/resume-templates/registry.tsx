import DajtiTemplate, { DAJTI_ACCENTS } from "./DajtiTemplate";
import VloraTemplate, { VLORA_ACCENTS } from "./VloraTemplate";
import ValbonaTemplate, { VALBONA_ACCENTS } from "./ValbonaTemplate";
import KsamilTemplate, { KSAMIL_ACCENTS } from "./KsamilTemplate";
import { ensureResumeFonts } from "./format";
import type { ResumeTemplateData } from "./types";

export type { ResumeTemplateData };

export interface ResumeTemplateDefinition {
  slug: string;
  label: string;
  description: string;
  /** Old template slugs that now open this design, so saved CVs keep working. */
  aliases: string[];
  accents: string[];
  /** Shows a round photo when the person adds one (initials otherwise). */
  photo: boolean;
  /** Single column with plain text: safest for applicant tracking systems. */
  atsSafe: boolean;
  isPremium?: boolean;
  Component: (props: { data: ResumeTemplateData }) => JSX.Element;
}

export const DEFAULT_TEMPLATE = "vlora";

export const RESUME_TEMPLATES: ResumeTemplateDefinition[] = [
  {
    slug: "vlora",
    label: "Vlora",
    description: "Single-column, ATS-first layout with refined serif headings",
    aliases: ["modern", "professional-modern", "professional", "classic", "academic-scholar", "academic", "ledger", "ledger-premium", "tech", "tech-minimal", "minimal"],
    accents: VLORA_ACCENTS,
    photo: false,
    atsSafe: true,
    Component: VloraTemplate,
  },
  {
    slug: "dajti",
    label: "Dajti",
    description: "Premium dark sidebar with contact icons, skills and language levels",
    aliases: ["creative", "creative-portfolio", "executive", "executive-premium", "vanguard", "vanguard-premium", "signature", "signature-premium"],
    accents: DAJTI_ACCENTS,
    photo: true,
    atsSafe: false,
    Component: DajtiTemplate,
  },
  {
    slug: "valbona",
    label: "Valbona",
    description: "Light sidebar with photo, icon contacts and skill ratings",
    aliases: ["nordic", "nordic-premium"],
    accents: VALBONA_ACCENTS,
    photo: true,
    atsSafe: false,
    Component: ValbonaTemplate,
  },
  {
    slug: "ksamil",
    label: "Ksamil",
    description: "Colour header with photo and summary, sidebar with skill bars",
    aliases: [],
    accents: KSAMIL_ACCENTS,
    photo: true,
    atsSafe: false,
    Component: KsamilTemplate,
  },
];

export function resolveTemplateSlug(value?: string | null): string {
  if (!value) return DEFAULT_TEMPLATE;
  const needle = value.trim().toLowerCase();
  const match = RESUME_TEMPLATES.find((t) => t.slug === needle || t.aliases.includes(needle));
  return match?.slug ?? DEFAULT_TEMPLATE;
}

export function getTemplate(slug?: string | null): ResumeTemplateDefinition {
  const resolved = resolveTemplateSlug(slug);
  return RESUME_TEMPLATES.find((t) => t.slug === resolved) ?? RESUME_TEMPLATES[0];
}

export function renderResumeTemplate(slug: string | null | undefined, data: ResumeTemplateData) {
  ensureResumeFonts();
  const t = getTemplate(slug);
  // An accent saved for another template is ignored, so every design keeps its own palette.
  const accent = data.accent && t.accents.map((a) => a.toLowerCase()).includes(data.accent.toLowerCase()) ? data.accent : undefined;
  const { Component } = t;
  return <Component data={{ ...data, accent }} />;
}

export const SAMPLE_RESUME: ResumeTemplateData = {
  personal_info: {
    full_name: "Elira Hoxha",
    email: "elira.hoxha@email.com",
    phone: "+355 69 234 5678",
    location: "Tirana, Albania",
    linkedin: "linkedin.com/in/elirahoxha",
    portfolio: "elirahoxha.dev",
  },
  headline: "Senior Product Manager",
  summary:
    "Product-minded professional with 7+ years of experience leading cross-functional teams, launching customer-facing products and growing revenue in fast-moving markets.",
  experience: [
    {
      company: "Balkan Digital Group",
      position: "Senior Product Manager",
      location: "Tirana",
      start_date: "2021-01",
      end_date: "",
      current: true,
      description: "Own the roadmap for a marketplace serving 200k monthly users across Albania and Kosovo.",
      achievements: [
        "Grew monthly active users by 62% in 18 months",
        "Led a team of 8 engineers and 2 designers",
        "Cut onboarding drop-off from 41% to 17%",
      ],
    },
    {
      company: "Adria Tech Solutions",
      position: "Business Analyst",
      location: "Tirana",
      start_date: "2018-09",
      end_date: "2020-12",
      current: false,
      description: "Translated client requirements into delivery plans for banking and telecom projects.",
      achievements: [
        "Delivered 14 projects on time and on budget",
        "Built reporting that saved 20 hours of manual work weekly",
      ],
    },
  ],
  education: [
    { institution: "University of Tirana", degree: "MSc", field: "Business Informatics", start_date: "2016", end_date: "2018", gpa: "9.4/10" },
    { institution: "University of Tirana", degree: "BSc", field: "Computer Science", start_date: "2013", end_date: "2016", gpa: "9.1/10" },
  ],
  skills: ["Product Strategy", "SQL & Analytics", "Agile / Scrum", "Stakeholder Management", "Figma", "A/B Testing"],
  skill_levels: { "Product Strategy": 5, "SQL & Analytics": 4, "Agile / Scrum": 5, "Stakeholder Management": 4, Figma: 3, "A/B Testing": 4 },
  certifications: [
    { name: "Professional Scrum Product Owner I", issuer: "Scrum.org", date: "2022" },
    { name: "Google Analytics Certification", issuer: "Google", date: "2021" },
  ],
  languages: ["Albanian (Native)", "English (C1)", "Italian (B1)"],
  cv_language: "en",
};

/** Fills empty fields with sample content so previews always look complete. */
export function withPreviewFallback(data: ResumeTemplateData): ResumeTemplateData {
  return {
    ...data,
    personal_info: data.personal_info?.full_name ? data.personal_info : SAMPLE_RESUME.personal_info,
    headline: data.headline || (data.personal_info?.full_name ? data.headline : SAMPLE_RESUME.headline),
    summary: data.summary || SAMPLE_RESUME.summary,
    experience: data.experience?.length ? data.experience : SAMPLE_RESUME.experience,
    education: data.education?.length ? data.education : SAMPLE_RESUME.education,
    skills: data.skills?.length ? data.skills : SAMPLE_RESUME.skills,
    skill_levels: data.skills?.length ? data.skill_levels : SAMPLE_RESUME.skill_levels,
    certifications: data.certifications?.length ? data.certifications : SAMPLE_RESUME.certifications,
    languages: data.languages?.length ? data.languages : SAMPLE_RESUME.languages,
  };
}
