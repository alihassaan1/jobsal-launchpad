import type { CSSProperties } from "react";
import type { ResumeTemplateData } from "./types";
import { contactItems, degreeLine, experienceRange, formatDate, formatRange, jobContent, labels, languageText } from "./format";
import { keep } from "./parts";

export const VLORA_ACCENTS = ["#1E40AF", "#141414", "#9E2A2F", "#0F766E"];

const SERIF = "'Source Serif 4', Georgia, 'Times New Roman', serif";
const SANS = "'Source Sans 3', 'Segoe UI', Arial, sans-serif";

/** Single column, real text, no tables or graphics: built to be read correctly by ATS software. */
export default function VloraTemplate({ data }: { data: ResumeTemplateData }) {
  const accent = data.accent && /^#[0-9a-f]{6}$/i.test(data.accent) ? data.accent : VLORA_ACCENTS[0];
  const L = labels(data.cv_language);
  const lang = data.cv_language;
  const p = data.personal_info;

  const h2: CSSProperties = { margin: 0, fontFamily: SERIF, fontSize: 14, fontWeight: 700, letterSpacing: 1.5, textTransform: "uppercase", borderBottom: `1.5px solid ${accent}`, paddingBottom: 4, color: "#141414", breakAfter: "avoid" };
  const row: CSSProperties = { display: "flex", justifyContent: "space-between", gap: 12, fontSize: 13 };

  return (
    <div className="cv-page" style={{ overflowWrap: "anywhere", wordBreak: "break-word", overflow: "hidden", width: 794, minHeight: 1123, boxSizing: "border-box", padding: "58px 68px 48px", background: "#FFFFFF", color: "#141414", fontFamily: SANS, display: "flex", flexDirection: "column", gap: 22, WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}>
      <header style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, textAlign: "center" }}>
        <h1 style={{ margin: 0, fontFamily: SERIF, fontSize: 40, fontWeight: 700, letterSpacing: -0.3 }}>{p.full_name}</h1>
        {data.headline && <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: accent }}>{data.headline}</p>}
        {contactItems(data).length > 0 && (
          <p style={{ margin: 0, fontSize: 12, color: "#444444" }}>
            {contactItems(data).map((c) => c.value).join("  |  ")}
          </p>
        )}
      </header>

      {data.summary && (
        <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <h2 style={h2}>{L.summary}</h2>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, whiteSpace: "pre-line" }}>{data.summary}</p>
        </section>
      )}

      {data.experience.length > 0 && (
        <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 style={h2}>{L.experience}</h2>
          {data.experience.map((exp, i) => {
            const { paragraph, bullets } = jobContent(exp);
            return (
              <article key={i} style={{ display: "flex", flexDirection: "column", gap: 3, ...keep }}>
                <div style={{ ...row, fontSize: 13.5 }}>
                  <span style={{ fontWeight: 700 }}>{exp.position}</span>
                  <span style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{experienceRange(exp, lang)}</span>
                </div>
                {(exp.company || exp.location) && (
                  <div style={{ ...row, color: "#444444" }}>
                    <span style={{ fontStyle: "italic" }}>{exp.company}</span>
                    <span>{exp.location}</span>
                  </div>
                )}
                {paragraph && <p style={{ margin: "4px 0 0", fontSize: 13, lineHeight: 1.55 }}>{paragraph}</p>}
                {bullets.length > 0 && (
                  <ul style={{ margin: "4px 0 0", paddingLeft: 18, listStyleType: "disc", fontSize: 13, lineHeight: 1.55 }}>
                    {bullets.map((b, j) => <li key={j}>{b}</li>)}
                  </ul>
                )}
              </article>
            );
          })}
        </section>
      )}

      {data.education.length > 0 && (
        <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <h2 style={h2}>{L.education}</h2>
          {data.education.map((edu, i) => (
            <div key={i} style={{ ...row, ...keep }}>
              <span>
                <span style={{ fontWeight: 700 }}>{degreeLine(edu.degree, edu.field)}</span>
                {edu.institution && `, ${edu.institution}`}
                {edu.gpa && `, ${L.gpa} ${edu.gpa}`}
              </span>
              <span style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{formatRange(edu.start_date, edu.end_date, lang)}</span>
            </div>
          ))}
        </section>
      )}

      {data.skills.length > 0 && (
        <section style={{ display: "flex", flexDirection: "column", gap: 8, ...keep }}>
          <h2 style={h2}>{L.skills}</h2>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6 }}>{data.skills.join(", ")}</p>
        </section>
      )}

      {data.certifications.length > 0 && (
        <section style={{ display: "flex", flexDirection: "column", gap: 8, ...keep }}>
          <h2 style={h2}>{L.certifications}</h2>
          {data.certifications.map((c, i) => (
            <div key={i} style={row}>
              <span><span style={{ fontWeight: 700 }}>{c.name}</span>{c.issuer && `, ${c.issuer}`}</span>
              <span style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{formatDate(c.date, lang)}</span>
            </div>
          ))}
        </section>
      )}

      {data.languages.length > 0 && (
        <section style={{ display: "flex", flexDirection: "column", gap: 8, ...keep }}>
          <h2 style={h2}>{L.languages}</h2>
          <p style={{ margin: 0, fontSize: 13 }}>{data.languages.map((x) => languageText(x, lang)).join(", ")}</p>
        </section>
      )}
    </div>
  );
}
