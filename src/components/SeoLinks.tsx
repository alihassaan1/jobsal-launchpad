import { Helmet } from "react-helmet";
import { useLocation } from "react-router-dom";
import { langFromPath, localizePath, stripLang } from "@/lib/router";

const SITE = "https://jobs.al";
// Public pages only. Blog articles set their own canonical (duplicates point to the original).
const PUBLIC = /^\/($|jobs($|\/)|companies($|\/)|blog$|pricing$|resume-templates$|resume-builder$|ai-resume-builder$|recommended-jobs$|privacy$|terms$|auth$)/;

/** Self-referencing canonical plus the Albanian/English pair for every public page. */
export default function SeoLinks() {
  const { pathname, search } = useLocation();
  const base = stripLang(pathname).replace(/(.)\/+$/, "$1");
  if (!PUBLIC.test(base)) return null;
  const page = base === "/jobs" ? Number(new URLSearchParams(search).get("page")) : 0;
  const query = page > 1 ? `?page=${page}` : "";
  const url = (lang: "sq" | "en") => SITE + localizePath(base, lang) + query;
  return (
    <Helmet>
      <link rel="canonical" href={url(langFromPath(pathname))} />
      <link rel="alternate" hrefLang="sq" href={url("sq")} />
      <link rel="alternate" hrefLang="en" href={url("en")} />
      <link rel="alternate" hrefLang="x-default" href={url("en")} />
    </Helmet>
  );
}
