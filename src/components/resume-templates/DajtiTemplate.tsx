import type { CSSProperties } from "react";
import type { ResumeTemplateData } from "./types";
import { contactItems, degreeLine, experienceRange, formatDate, formatRange, jobContent, labels, parseLanguage, levelLabel } from "./format";
import { Avatar, ContactIcon, keep } from "./parts";

export const DAJTI_ACCENTS = ["#16294A", "#1F2A2E", "#3A1E2B", "#22313F"];
const HIGHLIGHT: Record<string, string> = {
  "#16294A": "#7FB3E6",
  "#1F2A2E": "#8FD1B5",
  "#3A1E2B": "#E8B562",
  "#22313F": "#F29C8F",
};

const FONT = "Manrope, 'Segoe UI', Arial, sans-serif";

export default function DajtiTemplate({ data }: { data: ResumeTemplateData }) {
  const side = data.accent && /^#[0-9a-f]{6}$/i.test(data.accent) ? data.accent : DAJTI_ACCENTS[0];
  const hi = HIGHLIGHT[side.toUpperCase()] ?? "#7FB3E6";
  const L = labels(data.cv_language);
  const lang = data.cv_language;
  const p = data.personal_info;
  const [first, ...rest] = (p.full_name || "").trim().split(/\s+/);

  const sideH2: CSSProperties = { margin: 0, fontSize: 10.5, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase", color: "#9FB0C8" };
  const mainH2: CSSProperties = { margin: 0, display: "flex", alignItems: "center", gap: 10, fontSize: 12, fontWeight: 800, letterSpacing: 1.8, textTransform: "uppercase", color: side };
  const rule = <span style={{ flexGrow: 1, height: 1, background: "#DCE2EB" }} />;

  return (
    <div className="cv-page" style={{ overflowWrap: "anywhere", wordBreak: "break-word", overflow: "hidden", width: 794, minHeight: 1123, display: "grid", gridTemplateColumns: "262px minmax(0, 1fr)", background: "#FFFFFF", color: "#1B2230", fontFamily: FONT, WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}>
      <aside style={{ background: side, color: "#E8EDF5", padding: "52px 30px 40px", display: "flex", flexDirection: "column", gap: 30 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <Avatar photo={p.photo} name={p.full_name} size={96} style={{ border: `2px solid ${hi}` }} initialsStyle={{ color: "#FFFFFF" }} />
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <h1 style={{ margin: 0, fontSize: 30, lineHeight: 1.08, fontWeight: 800, color: "#FFFFFF", letterSpacing: -0.4, overflowWrap: "anywhere" }}>
              {first}
              {rest.length > 0 && <br />}
              {rest.join(" ")}
            </h1>
            {data.headline && <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: hi }}>{data.headline}</p>}
          </div>
        </div>

        {contactItems(data).length > 0 && (
          <section style={{ display: "flex", flexDirection: "column", gap: 11 }}>
            <h2 style={sideH2}>{L.contact}</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: 9, fontSize: 11.5, lineHeight: 1.4 }}>
              {contactItems(data).map((c) => (
                <span key={c.kind} style={{ display: "flex", gap: 9, alignItems: "center", overflowWrap: "anywhere" }}>
                  <ContactIcon kind={c.kind} />
                  {c.value}
                </span>
              ))}
            </div>
          </section>
        )}

        {data.skills.length > 0 && (
          <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <h2 style={sideH2}>{L.skills}</h2>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
              {data.skills.map((s) => (
                <span key={s} style={{ padding: "5px 10px", borderRadius: 4, background: "rgba(255,255,255,0.09)", fontSize: 11, fontWeight: 600 }}>{s}</span>
              ))}
            </div>
          </section>
        )}

        {data.languages.length > 0 && (
          <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <h2 style={sideH2}>{L.languages}</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 11.5 }}>
              {data.languages.map((entry) => {
                const l = parseLanguage(entry);
                return (
                  <div key={entry} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                    <span style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <span style={{ fontWeight: 600 }}>{l.name}</span>
                      {l.level && <span style={{ color: "#9FB0C8" }}>{levelLabel(l.level, lang)}</span>}
                    </span>
                    {l.pct !== null && (
                      <div style={{ height: 4, borderRadius: 2, background: "rgba(255,255,255,0.14)" }}>
                        <div style={{ width: `${l.pct}%`, height: 4, borderRadius: 2, background: hi }} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </aside>

      <main style={{ padding: "52px 44px 40px 40px", display: "flex", flexDirection: "column", gap: 28, minWidth: 0 }}>
        {data.summary && (
          <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <h2 style={mainH2}>{L.profile}{rule}</h2>
            <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.7, color: "#3A4456", whiteSpace: "pre-line" }}>{data.summary}</p>
          </section>
        )}

        {data.experience.length > 0 && (
          <section style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <h2 style={mainH2}>{L.experience}{rule}</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: 20, borderLeft: "2px solid #DCE2EB", marginLeft: 5, paddingLeft: 20 }}>
              {data.experience.map((exp, i) => {
                const { paragraph, bullets } = jobContent(exp);
                return (
                  <article key={i} style={{ display: "flex", flexDirection: "column", gap: 5, position: "relative", ...keep }}>
                    <span style={{ position: "absolute", left: -27, top: 4, width: 10, height: 10, borderRadius: 5, background: i === 0 ? side : "#FFFFFF", border: i === 0 ? "2px solid #FFFFFF" : `2px solid ${side}` }} />
                    <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", color: "#6A7890" }}>{experienceRange(exp, lang)}</span>
                    <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 800 }}>{exp.position}</h3>
                    <p style={{ margin: 0, fontSize: 12.5, fontWeight: 600, color: "#2B4C7E" }}>{[exp.company, exp.location].filter(Boolean).join(" · ")}</p>
                    {paragraph && <p style={{ margin: "2px 0 0", fontSize: 12, lineHeight: 1.65, color: "#3A4456" }}>{paragraph}</p>}
                    {bullets.length > 0 && (
                      <ul style={{ margin: 0, paddingLeft: 15, listStyleType: "disc", fontSize: 12, lineHeight: 1.65, color: "#3A4456" }}>
                        {bullets.map((b, j) => <li key={j}>{b}</li>)}
                      </ul>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {data.education.length > 0 && (
          <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <h2 style={mainH2}>{L.education}{rule}</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
              {data.education.map((edu, i) => (
                <div key={i} style={{ display: "flex", flexDirection: "column", gap: 3, padding: "12px 14px", borderRadius: 6, background: "#F3F6FA", ...keep }}>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: "#6A7890" }}>{formatRange(edu.start_date, edu.end_date, lang)}</span>
                  <span style={{ fontSize: 13, fontWeight: 800 }}>{degreeLine(edu.degree, edu.field)}</span>
                  <span style={{ fontSize: 11.5, color: "#3A4456" }}>{[edu.institution, edu.gpa && `${L.gpa} ${edu.gpa}`].filter(Boolean).join(" · ")}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {data.certifications.length > 0 && (
          <section style={{ display: "flex", flexDirection: "column", gap: 12, ...keep }}>
            <h2 style={mainH2}>{L.certifications}{rule}</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 12 }}>
              {data.certifications.map((c, i) => (
                <span key={i} style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                  <span style={{ fontWeight: 700 }}>{c.name}</span>
                  <span style={{ color: "#6A7890", whiteSpace: "nowrap" }}>{[c.issuer, formatDate(c.date, lang)].filter(Boolean).join(" · ")}</span>
                </span>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
