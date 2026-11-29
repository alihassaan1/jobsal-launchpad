export type CvLanguage = "en" | "sq";

export interface ResumeExperience {
  company: string;
  position: string;
  location?: string;
  start_date: string;
  end_date: string;
  /** Still in this job: the end date shows as "Present" / "Sot". */
  current?: boolean;
  description: string;
  achievements: string[];
}

export interface ResumeEducation {
  institution: string;
  degree: string;
  field: string;
  start_date: string;
  end_date: string;
  gpa: string;
}

export interface ResumeTemplateData {
  personal_info: {
    full_name: string;
    email: string;
    phone: string;
    location: string;
    linkedin: string;
    portfolio: string;
    /** Small JPEG data URL, resized in the browser before saving. */
    photo?: string;
  };
  /** Job title shown under the name, e.g. "Senior Product Manager". */
  headline?: string;
  summary: string;
  experience: ResumeExperience[];
  education: ResumeEducation[];
  skills: string[];
  /** Optional 1-5 rating per skill name; templates show dots/bars only when set. */
  skill_levels?: Record<string, number>;
  certifications: Array<{
    name: string;
    issuer: string;
    date: string;
  }>;
  languages: string[];
  /** Language of the section headings on the CV. */
  cv_language?: CvLanguage;
  /** Accent colour chosen for the current template. */
  accent?: string;
  template?: string;
}
