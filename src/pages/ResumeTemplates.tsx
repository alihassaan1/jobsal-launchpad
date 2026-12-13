import { useNavigate } from "@/lib/router";
import { Helmet } from "react-helmet";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Navigation from "@/components/Navigation";
import ResumeThumbnail from "@/components/resume-templates/ResumeThumbnail";
import { RESUME_TEMPLATES, SAMPLE_RESUME } from "@/components/resume-templates/registry";
import { useEnabledTemplates } from "@/hooks/useResumeAISettings";

const DESCRIPTIONS_SQ: Record<string, string> = {
  vlora: "Një kolonë, i ndërtuar për sistemet ATS, me tituj elegantë",
  dajti: "Shirit anësor i errët me ikona kontakti, aftësi dhe nivele gjuhësh",
  valbona: "Shirit anësor i çelët me foto, ikona dhe vlerësim aftësish",
  ksamil: "Kokë me ngjyrë, foto dhe përmbledhje, shirit anësor me aftësi",
};

export default function ResumeTemplates() {
  const { templates: enabledTemplates } = useEnabledTemplates();
  const { user } = useAuth();
  const { language } = useLanguage();
  const sq = language === "sq";
  const T = (en: string, al: string) => (sq ? al : en);
  const navigate = useNavigate();

  const openTemplate = (slug: string) => {
    const target = `/resume-builder?template=${slug}`;
    navigate(user ? target : `/auth?redirect=${encodeURIComponent(target)}`);
  };

  return (
    <>
      <Helmet>
        <title>{T("Free CV Templates | Professional Resume Designs | Jobs.al", "Modele CV falas | Dizajne profesionale | Jobs.al")}</title>
        <meta name="description" content="Free, professional CV templates with an AI writing assistant. ATS-friendly and photo layouts, in Albanian or English, downloadable as PDF." />
        <link rel="canonical" href="https://jobs.al/resume-templates" />
        <meta property="og:title" content="Free Professional CV Templates | Jobs.al" />
        <meta property="og:description" content="Build a professional CV in minutes with AI help, then download it as a PDF." />
      </Helmet>
      <Navigation />
      <div className="min-h-screen bg-gradient-to-br from-background via-background to-primary/5">
        <div className="container mx-auto px-4 py-12">
          <div className="mb-12 text-center">
            <h1 className="mb-4 text-4xl font-bold">{T("Professional CV templates", "Modele profesionale CV")}</h1>
            <p className="mx-auto max-w-2xl text-lg text-muted-foreground">
              {T(
                "Pick a design, fill it in with help from AI, and download a real PDF in Albanian or English. Free.",
                "Zgjidh një model, plotësoje me ndihmën e AI dhe shkarko një PDF në shqip ose anglisht. Falas.",
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
            {enabledTemplates.map((t) => (
              <Card key={t.slug} className="flex flex-col transition-shadow hover:shadow-lg">
                <CardHeader>
                  <CardTitle>{t.label}</CardTitle>
                  <CardDescription>{sq ? DESCRIPTIONS_SQ[t.slug] ?? t.description : t.description}</CardDescription>
                  <div className="flex gap-1">
                    {t.atsSafe && <Badge variant="secondary">{T("ATS-friendly", "I përshtatshëm për ATS")}</Badge>}
                    {t.photo && <Badge variant="outline">{T("Photo", "Foto")}</Badge>}
                  </div>
                </CardHeader>
                <CardContent className="flex-1">
                  <button type="button" onClick={() => openTemplate(t.slug)} className="block w-full overflow-hidden rounded border bg-muted" aria-label={`${t.label}`}>
                    <ResumeThumbnail slug={t.slug} data={{ ...SAMPLE_RESUME, cv_language: sq ? "sq" : "en" }} fullPage />
                  </button>
                </CardContent>
                <CardFooter>
                  <Button className="w-full" onClick={() => openTemplate(t.slug)}>{T("Use this template", "Përdor këtë model")}</Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
