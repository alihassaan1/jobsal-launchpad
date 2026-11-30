import type { CSSProperties } from "react";
import type { ResumeTemplateData } from "./types";
import { contactItems, degreeLine, experienceRange, formatDate, formatRange, hasSkillLevels, jobContent, labels, parseLanguage, skillLevel, levelLabel } from "./format";
import { Avatar, keep } from "./parts";

export const KSAMIL_ACCENTS = ["#0E4D49", "#16294A", "#3B2F5C", "#4A2A1E"];
const HIGHLIGHT: Record<string, string> = {
  "#0E4D49": "#6FD3C3",
  "#16294A": "#9CC9E8",
  "#3B2F5C": "#C9B8F2",
  "#4A2A1E": "#F2C46D",
};

const HEAD = "Outfit, 'Segoe UI', Arial, sans-serif";
const BODY = "Inter, 'Segoe UI', Arial, sans-serif";

export default function KsamilTemplate({ data }: { data: ResumeTemplateData }) {
  const band = data.accent && /^#[0-9a-f]{6}$/i.test(data.accent) ? data.accent : KSAMIL_ACCENTS[0];
  const hi = HIGHLIGHT[band.toUpperCase()] ?? "#6FD3C3";
  const L = labels(data.cv_language);
  const lang = data.cv_language;
  const p = data.personal_info;
  const levels = hasSkillLevels(data);

  const sideH2: CSSProperties = { margin: 0, fontFamily: HEAD, fontSize: 14, fontWeight: 700, color: band };
  const mainH2: CSSProperties = { margin: 0, fontFamily: HEAD, fontSize: 18, fontWeight: 700, color: band, display: "flex", alignItems: "center", gap: 10 };
  const marker = <span style={{ width: 8, height: 8, background: hi }} />;

  return (
    <div className="cv-page" style={{ overflowWrap: "anywhere", wordBreak: "break-word", overflow: "hidden", width: 794, minHeight: 1123, background: "#FFFFFF", color: "#17211F", fontFamily: BODY, display: "flex", flexDirection: "column", WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}>
      <header style={{ background: band, color: "#FFFFFF", padding: "40px 52px 36px", display: "flex", alignItems: "center", gap: 28 }}>
        <Avatar photo={p.photo} name={p.full_name} size={108} style={{ background: "rgba(255,255,255,0.12)", border: `3px solid ${hi}` }} initialsStyle={{ color: "#FFFFFF", fontFamily: HEAD }} />
        <div style={{ display: "flex", flexDirection: "column", gap: 6, flexGrow: 1, minWidth: 0 }}>
          <h1 style={{ margin: 0, fontFamily: HEAD, fontSize: 44, fontWeight: 700, lineHeight: 1, letterSpacing: -0.6 }}>{p.full_name}</h1>
          {data.headline && <p style={{ margin: 0, fontFamily: HEAD, fontSize: 16, fontWeight: 500, color: hi }}>{data.headline}</p>}
          {data.summary && <p style={{ margin: "6px 0 0", fontSize: 12, lineHeight: 1.6, color: "rgba(255,255,255,0.82)", maxWidth: 480, whiteSpace: "pre-line" }}>{data.summary}</p>}
        </div>
      </header>

      <div style={{ display: "grid", gridTemplateColumns: "236px minmax(0, 1fr)", flexGrow: 1 }}>
        <aside style={{ background: "#F1F6F5", padding: "32px 26px 36px 52px", display: "flex", flexDirection: "column", gap: 26 }}>
          {contactItems(data).length > 0 && (
            <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <h2 style={sideH2}>{L.contact}</h2>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 11.5, color: "#33423F", lineHeight: 1.4 }}>
                {contactItems(data).map((c) => <span key={c.kind} style={{ overflowWrap: "anywhere" }}>{c.value}</span>)}
              </div>
            </section>
          )}

          {data.skills.length > 0 && (
            <section style={{ display: "flex", flexDirection: "column", gap: 11 }}>
              <h2 style={sideH2}>{L.skills}</h2>
              <div style={{ display: "flex", flexDirection: "column", gap: 9, fontSize: 11.5, color: "#33423F" }}>
                {data.skills.map((s) => {
                  const lv = skillLevel(data, s);
                  return (
                    <div key={s} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                      <span>{s}</span>
                      {levels && lv !== null && (
                        <div style={{ height: 4, background: "#D6E3E1" }}>
                          <div style={{ width: `${lv * 20}%`, height: 4, background: band }} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {data.languages.length > 0 && (
            <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <h2 style={sideH2}>{L.languages}</h2>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 11.5, color: "#33423F" }}>
                {data.languages.map((entry) => {
                  const l = parseLanguage(entry);
                  return (
                    <span key={entry}>
                      <span style={{ fontWeight: 600 }}>{l.name}</span>
                      {l.level && ` · ${levelLabel(l.level, lang)}`}
                    </span>
                  );
                })}
              </div>
            </section>
          )}

          {data.certifications.length > 0 && (
            <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <h2 style={sideH2}>{L.certifications}</h2>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 11.5, lineHeight: 1.4, color: "#33423F" }}>
                {data.certifications.map((c, i) => (
                  <span key={i}>
                    <span style={{ fontWeight: 600 }}>{c.name}</span>
                    <br />
                    {[c.issuer, formatDate(c.date, lang)].filter(Boolean).join(", ")}
                  </span>
                ))}
              </div>
            </section>
          )}
        </aside>

        <main style={{ padding: "32px 52px 36px 34px", display: "flex", flexDirection: "column", gap: 24, minWidth: 0 }}>
          {data.experience.length > 0 && (
            <section style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <h2 style={mainH2}>{marker}{L.experience}</h2>
              {data.experience.map((exp, i) => {
                const { paragraph, bullets } = jobContent(exp);
                return (
                  <article key={i} style={{ display: "flex", flexDirection: "column", gap: 4, ...keep }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
                      <h3 style={{ margin: 0, fontFamily: HEAD, fontSize: 15.5, fontWeight: 600 }}>{exp.position}</h3>
                      <span style={{ fontSize: 11, fontWeight: 600, color: "#5B6E6A", whiteSpace: "nowrap" }}>{experienceRange(exp, lang)}</span>
                    </div>
                    <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: band }}>{[exp.company, exp.location].filter(Boolean).join(" · ")}</p>
                    {paragraph && <p style={{ margin: "4px 0 0", fontSize: 12, lineHeight: 1.65, color: "#3A4846" }}>{paragraph}</p>}
                    {bullets.length > 0 && (
                      <ul style={{ margin: "4px 0 0", paddingLeft: 15, listStyleType: "disc", fontSize: 12, lineHeight: 1.65, color: "#3A4846" }}>
                        {bullets.map((b, j) => <li key={j}>{b}</li>)}
                      </ul>
                    )}
                  </article>
                );
              })}
            </section>
          )}

          {data.education.length > 0 && (
            <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <h2 style={mainH2}>{marker}{L.education}</h2>
              {data.education.map((edu, i) => (
                <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12, ...keep }}>
                  <span>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>{degreeLine(edu.degree, edu.field)}</span>
                    <br />
                    <span style={{ color: "#5B6E6A" }}>{[edu.institution, edu.gpa && `${L.gpa} ${edu.gpa}`].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 600, color: "#5B6E6A", whiteSpace: "nowrap" }}>{formatRange(edu.start_date, edu.end_date, lang)}</span>
                </div>
              ))}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
