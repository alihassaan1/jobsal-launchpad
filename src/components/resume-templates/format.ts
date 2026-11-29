import type { CvLanguage, ResumeExperience, ResumeTemplateData } from "./types";

/** Section headings and small words used on the CV itself, in both languages. */
const LABELS = {
  en: {
    profile: "Profile",
    summary: "Summary",
    experience: "Experience",
    workExperience: "Work Experience",
    education: "Education",
    skills: "Skills",
    languages: "Languages",
    certifications: "Certifications",
    contact: "Contact",
    present: "Present",
    to: "to",
    gpa: "GPA",
    photo: "Photo",
  },
  sq: {
    profile: "Profili",
    summary: "Përmbledhje",
    experience: "Përvoja",
    workExperience: "Përvoja e punës",
    education: "Arsimimi",
    skills: "Aftësitë",
    languages: "Gjuhët",
    certifications: "Certifikatat",
    contact: "Kontakti",
    present: "Sot",
    to: "deri",
    gpa: "Mesatarja",
    photo: "Foto",
  },
} as const;

export type Labels = { [K in keyof (typeof LABELS)["en"]]: string };

export function labels(lang?: CvLanguage): Labels {
  return LABELS[lang === "sq" ? "sq" : "en"];
}

const MONTHS = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  sq: ["Jan", "Shk", "Mar", "Pri", "Maj", "Qer", "Kor", "Gus", "Sht", "Tet", "Nën", "Dhj"],
};

/** "2021-03" -> "Mar 2021"; "2021" stays "2021"; free text is kept as typed. */
export function formatDate(value: string | undefined, lang?: CvLanguage): string {
  const v = String(value ?? "").trim();
  const m = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(v);
  if (!m) return v;
  const month = Number(m[2]);
  if (month < 1 || month > 12) return m[1];
  return `${MONTHS[lang === "sq" ? "sq" : "en"][month - 1]} ${m[1]}`;
}

/** Date range for a job or degree. Empty end date on a current job reads "Present". */
export function formatRange(
  start: string | undefined,
  end: string | undefined,
  lang?: CvLanguage,
  current?: boolean,
): string {
  const L = labels(lang);
  const s = formatDate(start, lang);
  const isPresent = current || /^(present|current|now|sot|tani)$/i.test(String(end ?? "").trim());
  const e = isPresent ? L.present : formatDate(end, lang);
  if (s && e) return `${s} – ${e}`;
  return s || e;
}

/** Jobs: an empty end date means the person still works there (how older CVs were saved). */
export function experienceRange(exp: ResumeExperience, lang?: CvLanguage): string {
  const current = exp.current ?? (!String(exp.end_date ?? "").trim() && !!String(exp.start_date ?? "").trim());
  return formatRange(exp.start_date, exp.end_date, lang, current);
}

const BULLET = /^\s*(?:[-*•▪◦–]|\d+[.)])\s+/;

/**
 * Splits a job description into a paragraph and bullet lines, and merges in
 * the separate achievements list. Lines that start with "-", "•" or "1." become
 * bullets, so text typed or pasted with bullets never renders as one run-on line.
 */
export function jobContent(exp: ResumeExperience): { paragraph: string; bullets: string[] } {
  const lines = String(exp.description ?? "")
    .replace(/\*\*/g, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const para: string[] = [];
  const bullets: string[] = [];
  for (const line of lines) {
    if (BULLET.test(line)) bullets.push(line.replace(BULLET, "").trim());
    else if (bullets.length) bullets.push(line);
    else para.push(line);
  }
  for (const a of exp.achievements ?? []) {
    const t = String(a ?? "").replace(BULLET, "").trim();
    if (t && !bullets.includes(t)) bullets.push(t);
  }
  return { paragraph: para.join(" "), bullets };
}

export function initials(name: string): string {
  const parts = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "CV";
  return ((parts[0][0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

const LEVELS: [RegExp, number, string][] = [
  [/native|mother|amtare|vendase|nënë/i, 100, "Native"],
  [/\bC2\b|proficient|bilingual|perfect/i, 92, "C2"],
  [/\bC1\b|fluent|advanced|rrjedhshëm|avancuar/i, 82, "C1"],
  [/\bB2\b|upper/i, 68, "B2"],
  [/\bB1\b|intermediate|mesatar|mesëm/i, 55, "B1"],
  [/\bA2\b|elementary|basic|bazë|fillestar/i, 38, "A2"],
  [/\bA1\b|beginner/i, 25, "A1"],
];

/** "English (Fluent)" -> { name: "English", level: "Fluent", pct: 82 }. pct is null when no level is given. */
export function parseLanguage(entry: string): { name: string; level: string; pct: number | null } {
  const raw = String(entry ?? "").trim();
  const m = /^(.*?)\s*(?:\(([^)]+)\)|[-–:,]\s*(.+))$/.exec(raw);
  const name = (m ? m[1] : raw).trim() || raw;
  const level = (m ? m[2] || m[3] : "")?.trim() ?? "";
  if (!level) return { name, level: "", pct: null };
  const hit = LEVELS.find(([re]) => re.test(level));
  return { name, level, pct: hit ? hit[1] : null };
}

/** Shows the level in the CV's language ("Native" becomes "Amtare" on an Albanian CV). */
export function levelLabel(level: string, lang?: CvLanguage): string {
  if (lang === "sq" && /^native$/i.test(level.trim())) return "Amtare";
  if (lang !== "sq" && /^amtare$/i.test(level.trim())) return "Native";
  return level;
}

/** "English (C1)" with the level shown in the CV's language. */
export function languageText(entry: string, lang?: CvLanguage): string {
  const l = parseLanguage(entry);
  return l.level ? `${l.name} (${levelLabel(l.level, lang)})` : l.name;
}

export function skillLevel(data: ResumeTemplateData, skill: string): number | null {
  const v = data.skill_levels?.[skill];
  return typeof v === "number" && v >= 1 && v <= 5 ? Math.round(v) : null;
}

export function hasSkillLevels(data: ResumeTemplateData): boolean {
  return data.skills.some((s) => skillLevel(data, s) !== null);
}

/** Contact lines in display order, empty ones removed. */
export function contactItems(data: ResumeTemplateData) {
  const p = data.personal_info;
  return [
    { kind: "email" as const, value: p.email },
    { kind: "phone" as const, value: p.phone },
    { kind: "location" as const, value: p.location },
    { kind: "linkedin" as const, value: p.linkedin?.replace(/^https?:\/\/(www\.)?/i, "") },
    { kind: "web" as const, value: p.portfolio?.replace(/^https?:\/\/(www\.)?/i, "") },
  ].filter((c) => c.value && c.value.trim());
}

export function degreeLine(degree?: string, field?: string): string {
  const d = String(degree ?? "").trim();
  const f = String(field ?? "").trim();
  if (d && f) return `${d}, ${f}`;
  return d || f;
}

const FONT_HREF =
  "https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Outfit:wght@400;500;600;700&family=Inter:wght@400;500;600;700&family=Source+Serif+4:opsz,wght@8..60,600;8..60,700&family=Source+Sans+3:wght@400;600;700&display=swap";

/** Loads the CV fonts once. Safe to call on every render. */
export function ensureResumeFonts() {
  if (typeof document === "undefined") return;
  if (document.getElementById("resume-template-fonts")) return;
  const link = document.createElement("link");
  link.id = "resume-template-fonts";
  link.rel = "stylesheet";
  link.href = FONT_HREF;
  document.head.appendChild(link);
}

/** Readable text colour (dark or white) for a given background hex. */
export function onColor(hex: string): string {
  const h = hex.replace("#", "");
  if (h.length !== 6) return "#FFFFFF";
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.45 ? "#14161A" : "#FFFFFF";
}
