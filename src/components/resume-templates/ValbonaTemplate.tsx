import type { CSSProperties } from "react";
import type { ResumeTemplateData } from "./types";
import { contactItems, degreeLine, experienceRange, formatDate, formatRange, hasSkillLevels, jobContent, labels, parseLanguage, skillLevel, levelLabel } from "./format";
import { Avatar, ContactIcon, keep } from "./parts";

export const VALBONA_ACCENTS = ["#1F3A68", "#9E2A2F", "#0F766E", "#5B3A8C"];
const TINT: Record<string, string> = {
  "#1F3A68": "#EEF3F8",
  "#9E2A2F": "#F7EFEE",
  "#0F766E": "#EDF5F2",
  "#5B3A8C": "#F3F0F7",
};

const FONT = "'Plus Jakarta Sans', 'Segoe UI', Arial, sans-serif";

export default function ValbonaTemplate({ data }: { data: ResumeTemplateData }) {
  const accent = data.accent && /^#[0-9a-f]{6}$/i.test(data.accent) ? data.accent : VALBONA_ACCENTS[0];
  const tint = TINT[accent.toUpperCase()] ?? "#F2F4F7";
  const L = labels(data.cv_language);
  const lang = data.cv_language;
  const p = data.personal_info;
  const levels = hasSkillLevels(data);

  const sideH2: CSSProperties = { margin: 0, fontSize: 11, fontWeight: 800, letterSpacing: 1.8, textTransform: "uppercase", color: accent };
  const mainH2: CSSProperties = { margin: 0, fontSize: 13, fontWeight: 800, letterSpacing: 1.6, textTransform: "uppercase", color: "#19202B" };
  const dateCol: CSSProperties = { fontSize: 11, fontWeight: 700, color: accent };
  const twoCol: CSSProperties = { display: "grid", gridTemplateColumns: "92px minmax(0, 1fr)", gap: 16 };

  const dot = (on: boolean, k: number) => (
    <span key={k} style={{ width: 7, height: 7, borderRadius: 4, background: on ? accent : "#C3CEDD" }} />
  );

  return (
    <div className="cv-page" style={{ overflowWrap: "anywhere", wordBreak: "break-word", overflow: "hidden", width: 794, minHeight: 1123, display: "grid", gridTemplateColumns: "250px minmax(0, 1fr)", background: "#FFFFFF", color: "#19202B", fontFamily: FONT, WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}>
      <aside style={{ background: tint, padding: "48px 28px 40px", display: "flex", flexDirection: "column", gap: 28 }}>
        <Avatar photo={p.photo} name={p.full_name} size={132} style={{ alignSelf: "center", background: "#D5DEEA", border: "4px solid #FFFFFF" }} initialsStyle={{ color: accent, fontSize: 40 }} />

        {contactItems(data).length > 0 && (
          <section style={{ display: "flex", flexDirection: "column", gap: 11 }}>
            <h2 style={sideH2}>{L.contact}</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 11.5, color: "#2F3A4A" }}>
              {contactItems(data).map((c) => (
                <span key={c.kind} style={{ display: "flex", gap: 9, alignItems: "center", overflowWrap: "anywhere" }}>
                  <span style={{ width: 24, height: 24, borderRadius: 12, background: accent, color: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <ContactIcon kind={c.kind} size={12} strokeWidth={2.2} />
                  </span>
                  {c.value}
                </span>
              ))}
            </div>
          </section>
        )}

        {data.skills.length > 0 && (
          <section style={{ display: "flex", flexDirection: "column", gap: 11 }}>
            <h2 style={sideH2}>{L.skills}</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: 9, fontSize: 11.5, color: "#2F3A4A" }}>
              {data.skills.map((s) => {
                const lv = skillLevel(data, s);
                return (
                  <span key={s} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    {s}
                    {levels && lv !== null && <span style={{ display: "flex", gap: 3 }}>{[1, 2, 3, 4, 5].map((k) => dot(k <= lv, k))}</span>}
                  </span>
                );
              })}
            </div>
          </section>
        )}

        {data.languages.length > 0 && (
          <section style={{ display: "flex", flexDirection: "column", gap: 11 }}>
            <h2 style={sideH2}>{L.languages}</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: 7, fontSize: 11.5, color: "#2F3A4A" }}>
              {data.languages.map((entry) => {
                const l = parseLanguage(entry);
                return (
                  <span key={entry} style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <span style={{ fontWeight: 700 }}>{l.name}</span>
                    {levelLabel(l.level, lang)}
                  </span>
                );
              })}
            </div>
          </section>
        )}
      </aside>

      <main style={{ padding: "52px 46px 40px 40px", display: "flex", flexDirection: "column", gap: 26, minWidth: 0 }}>
        <header style={{ display: "flex", flexDirection: "column", gap: 8, paddingBottom: 22, borderBottom: "1px solid #E1E7EF" }}>
          <h1 style={{ margin: 0, fontSize: 40, fontWeight: 800, lineHeight: 1.05, letterSpacing: -0.8 }}>{p.full_name}</h1>
          {data.headline && <p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: accent }}>{data.headline}</p>}
          {data.summary && <p style={{ margin: "6px 0 0", fontSize: 12.5, lineHeight: 1.7, color: "#3E4858", whiteSpace: "pre-line" }}>{data.summary}</p>}
        </header>

        {data.experience.length > 0 && (
          <section style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <h2 style={mainH2}>{L.workExperience}</h2>
            {data.experience.map((exp, i) => {
              const { paragraph, bullets } = jobContent(exp);
              return (
                <article key={i} style={{ ...twoCol, ...keep }}>
                  <div style={{ ...dateCol, lineHeight: 1.5 }}>{experienceRange(exp, lang)}</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
                    <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 800 }}>{exp.position}</h3>
                    <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: "#5B6B82" }}>{[exp.company, exp.location].filter(Boolean).join(", ")}</p>
                    {paragraph && <p style={{ margin: "4px 0 0", fontSize: 12, lineHeight: 1.65, color: "#3E4858" }}>{paragraph}</p>}
                    {bullets.length > 0 && (
                      <ul style={{ margin: "4px 0 0", paddingLeft: 15, listStyleType: "disc", fontSize: 12, lineHeight: 1.65, color: "#3E4858" }}>
                        {bullets.map((b, j) => <li key={j}>{b}</li>)}
                      </ul>
                    )}
                  </div>
                </article>
              );
            })}
          </section>
        )}

        {data.education.length > 0 && (
          <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <h2 style={mainH2}>{L.education}</h2>
            {data.education.map((edu, i) => (
              <div key={i} style={{ ...twoCol, fontSize: 12, ...keep }}>
                <span style={{ ...dateCol, fontSize: 12 }}>{formatRange(edu.start_date, edu.end_date, lang)}</span>
                <span>
                  <span style={{ fontWeight: 800 }}>{degreeLine(edu.degree, edu.field)}</span>
                  <br />
                  <span style={{ color: "#5B6B82" }}>{[edu.institution, edu.gpa && `${L.gpa} ${edu.gpa}`].filter(Boolean).join(" · ")}</span>
                </span>
              </div>
            ))}
          </section>
        )}

        {data.certifications.length > 0 && (
          <section style={{ display: "flex", flexDirection: "column", gap: 12, ...keep }}>
            <h2 style={mainH2}>{L.certifications}</h2>
            {data.certifications.map((c, i) => (
              <div key={i} style={{ ...twoCol, fontSize: 12 }}>
                <span style={{ ...dateCol, fontSize: 12 }}>{formatDate(c.date, lang)}</span>
                <span><span style={{ fontWeight: 700 }}>{c.name}</span>{c.issuer && `, ${c.issuer}`}</span>
              </div>
            ))}
          </section>
        )}
      </main>
    </div>
  );
}
