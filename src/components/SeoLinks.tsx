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
  // Site-wide fallbacks. Pages that set their own tags override these.
  const defaults = (
    <Helmet>
      <meta name="description" content={"Albania Jobs. Find job vacancies in Albania. Browse jobs in Tirana, Berat, Durres and other cities, Post a free job or create your cv online with our AI resume builder. Jobs for foreigners too."} />
      <meta name="keywords" content={"Albania jobs, jobs in albania, jobs in tirana, cv shqip, job vacancies, pune shqiperi, pune ne tirane, albania job portal, al jobs, jobs al,"} />
      <meta property="og:title" content={"Jobs.al | Jobs in Albania, Job Vacancies and Career Portal"} />
      <meta property="og:description" content={"Albania's #1 job portal. Browse job vacancies in Tirana, Durres & all Albanian cities. Free AI resume builder included."} />
      <meta property="og:url" content={"https://jobs.al"} />
      <meta property="og:image" content={"https://jobs.al/og-image.jpg"} />
      <meta property="og:locale" content={"en_US"} />
      <meta name="twitter:image" content={"https://jobs.al/og-image.jpg"} />
    </Helmet>
  );
  if (!PUBLIC.test(base)) return defaults;
  const page = base === "/jobs" ? Number(new URLSearchParams(search).get("page")) : 0;
  const query = page > 1 ? `?page=${page}` : "";
  const url = (lang: "sq" | "en") => SITE + localizePath(base, lang) + query;
  return (
    <>
      {defaults}
    <Helmet>
      <link rel="canonical" href={url(langFromPath(pathname))} />
      <link rel="alternate" hrefLang="sq" href={url("sq")} />
      <link rel="alternate" hrefLang="en" href={url("en")} />
      <link rel="alternate" hrefLang="x-default" href={url("en")} />
    </Helmet>
    </>
  );
}
