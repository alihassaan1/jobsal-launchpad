import { useState, useEffect, useRef, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/hooks/use-toast";
import {
  Loader2, Sparkles, Download, Save, Palette, Trash2, Plus, Upload, X, ImagePlus, ChevronUp, ChevronDown,
} from "lucide-react";
import TemplateSelector from "@/components/TemplateSelector";
import { renderResumeTemplate, resolveTemplateSlug, getTemplate, DEFAULT_TEMPLATE } from "@/components/resume-templates/registry";
import type { ResumeTemplateData, ResumeExperience, CvLanguage } from "@/components/resume-templates/types";
import { printResume } from "@/lib/printResume";
import Navigation from "@/components/Navigation";
import { useResumeAISettings, isOn } from "@/hooks/useResumeAISettings";

type ResumeData = ResumeTemplateData;

const A4_W = 794;
const A4_H = 1123;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LANGUAGE_LEVELS = ["Native", "C2", "C1", "B2", "B1", "A2", "A1"];

const emptyExperience = (): ResumeExperience => ({
  company: "", position: "", location: "", start_date: "", end_date: "", current: false, description: "", achievements: [],
});

/** Fills in every field so older saved CVs and AI imports never break the editor. */
function normalize(raw: Partial<ResumeData> | null | undefined, fallbackLang: CvLanguage): ResumeData {
  const r = raw ?? {};
  const pi = r.personal_info ?? ({} as ResumeData["personal_info"]);
  return {
    personal_info: {
      full_name: pi.full_name ?? "", email: pi.email ?? "", phone: pi.phone ?? "", location: pi.location ?? "",
      linkedin: pi.linkedin ?? "", portfolio: pi.portfolio ?? "", photo: pi.photo || undefined,
    },
    headline: r.headline ?? "",
    summary: r.summary ?? "",
    experience: (r.experience ?? []).map((e) => ({
      ...emptyExperience(),
      ...e,
      achievements: Array.isArray(e?.achievements) ? e.achievements.filter(Boolean) : [],
    })),
    education: (r.education ?? []).map((e) => ({
      institution: e?.institution ?? "", degree: e?.degree ?? "", field: e?.field ?? "",
      start_date: e?.start_date ?? "", end_date: e?.end_date ?? "", gpa: e?.gpa ?? "",
    })),
    skills: (r.skills ?? []).filter(Boolean),
    skill_levels: r.skill_levels ?? {},
    certifications: (r.certifications ?? []).map((c) => ({ name: c?.name ?? "", issuer: c?.issuer ?? "", date: c?.date ?? "" })),
    languages: (r.languages ?? []).filter(Boolean),
    cv_language: r.cv_language ?? fallbackLang,
    accent: r.accent,
    template: r.template,
  };
}

/** Calls an edge function and surfaces its own error message instead of "non-2xx status". */
async function callFunction<T>(name: string, body: unknown): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    let message = error.message;
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.json === "function") {
        const j = await ctx.json();
        if (j?.error) message = j.error;
      }
    } catch { /* keep default */ }
    throw new Error(message);
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}

/** Crops to a centred square and shrinks to 360px so the photo stays small inside the CV data. */
async function resizePhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    const size = 360;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const s = Math.min(img.naturalWidth, img.naturalHeight);
    canvas.getContext("2d")!.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, size, size);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const fileToBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

/** Scales the A4 page to the panel width and marks where page 2+ will start in the PDF. */
function ScaledPreview({ innerRef, children, pageLabel }: { innerRef: React.RefObject<HTMLDivElement>; children: ReactNode; pageLabel: string }) {
  const outer = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(A4_H);

  useEffect(() => {
    const o = outer.current, i = innerRef.current;
    if (!o || !i) return;
    const ro = new ResizeObserver(() => {
      setWidth(o.clientWidth);
      setHeight(Math.max(A4_H, i.scrollHeight));
    });
    ro.observe(o);
    ro.observe(i);
    return () => ro.disconnect();
  }, [innerRef]);

  const scale = width ? Math.min(1, width / A4_W) : 0.6;
  const pages = Math.ceil((height - 4) / A4_H);

  return (
    <div ref={outer} className="w-full">
      <div className="relative mx-auto" style={{ width: A4_W * scale, height: height * scale }}>
        <div
          ref={innerRef}
          className="absolute left-0 top-0 bg-white shadow-2xl"
          style={{ width: A4_W, transform: `scale(${scale})`, transformOrigin: "top left" }}
        >
          {children}
        </div>
        {Array.from({ length: Math.max(0, pages - 1) }, (_, k) => (
          <div
            key={k}
            className="pointer-events-none absolute left-0 right-0 border-t-2 border-dashed border-primary/60"
            style={{ top: A4_H * (k + 1) * scale }}
          >
            <span className="absolute right-1 -top-5 rounded bg-primary px-1.5 py-0.5 text-[10px] font-medium text-primary-foreground">
              {pageLabel} {k + 2}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ResumeBuilder() {
  const { user, loading: authLoading } = useAuth();
  const { language } = useLanguage();
  const sq = language === "sq";
  const T = (en: string, al: string) => (sq ? al : en);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const templateParam = searchParams.get("template");
  const resumeId = searchParams.get("id");
  const queryClient = useQueryClient();
  const { data: aiSettings } = useResumeAISettings();
  const aiEnabled = isOn(aiSettings, "resume_ai_enabled");

  const [resumeData, setResumeData] = useState<ResumeData>(() => normalize(null, sq ? "sq" : "en"));
  const [aiLoadingKey, setAiLoadingKey] = useState<string | null>(null);
  const [selectedTemplate, setSelectedTemplate] = useState(DEFAULT_TEMPLATE);
  const [templateSelectorOpen, setTemplateSelectorOpen] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [skillDraft, setSkillDraft] = useState("");
  const previewRef = useRef<HTMLDivElement>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);

  const lang = resumeData.cv_language ?? "en";
  const currentTemplate = getTemplate(selectedTemplate);

  useEffect(() => {
    if (!authLoading && !user) navigate("/auth?redirect=/resume-builder", { replace: true });
  }, [authLoading, user, navigate]);

  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  const updateResume = (updater: (prev: ResumeData) => ResumeData) => {
    setIsDirty(true);
    setResumeData(updater);
  };
  const setInfo = (key: keyof ResumeData["personal_info"], value: string | undefined) =>
    updateResume((prev) => ({ ...prev, personal_info: { ...prev.personal_info, [key]: value } }));
  const setExp = (index: number, patch: Partial<ResumeExperience>) =>
    updateResume((prev) => ({ ...prev, experience: prev.experience.map((e, i) => (i === index ? { ...e, ...patch } : e)) }));
  const setEdu = (index: number, patch: Partial<ResumeData["education"][number]>) =>
    updateResume((prev) => ({ ...prev, education: prev.education.map((e, i) => (i === index ? { ...e, ...patch } : e)) }));
  const setCert = (index: number, patch: Partial<ResumeData["certifications"][number]>) =>
    updateResume((prev) => ({ ...prev, certifications: prev.certifications.map((e, i) => (i === index ? { ...e, ...patch } : e)) }));
  const moveExp = (index: number, dir: -1 | 1) =>
    updateResume((prev) => {
      const next = [...prev.experience];
      const j = index + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[index], next[j]] = [next[j], next[index]];
      return { ...prev, experience: next };
    });

  // Older gallery links pass a template row id; new ones pass the slug.
  const templateIsUuid = !!templateParam && UUID_RE.test(templateParam);
  const { data: templateRow } = useQuery({
    queryKey: ["resume-template", templateParam],
    queryFn: async () => {
      const { data, error } = await supabase.from("resume_templates").select("slug, category").eq("id", templateParam!).maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: templateIsUuid,
  });
  useEffect(() => {
    if (resumeId || !templateParam) return;
    if (!templateIsUuid) setSelectedTemplate(resolveTemplateSlug(templateParam));
    else if (templateRow) setSelectedTemplate(resolveTemplateSlug(templateRow.slug || templateRow.category));
  }, [templateParam, templateIsUuid, templateRow, resumeId]);

  const { data: existingResume, isLoading: resumeLoading } = useQuery({
    queryKey: ["resume", resumeId],
    queryFn: async () => {
      if (!resumeId || !user) return null;
      const { data, error } = await supabase.from("resumes").select("*").eq("id", resumeId).eq("user_id", user.id).single();
      if (error) throw error;
      return data;
    },
    enabled: !!resumeId && !!user,
  });

  useEffect(() => {
    if (!existingResume?.data) return;
    const loaded = normalize(existingResume.data as unknown as ResumeData, sq ? "sq" : "en");
    setResumeData(loaded);
    setSelectedTemplate(resolveTemplateSlug(loaded.template));
    setIsDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existingResume]);

  // ?export=1 (Download on My Resumes) opens the PDF dialog once the CV has loaded
  const shouldAutoExport = searchParams.get("export") === "1";
  useEffect(() => {
    if (!shouldAutoExport || resumeLoading || !existingResume) return;
    const t = setTimeout(() => exportToPDF(), 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldAutoExport, resumeLoading, existingResume]);

  const saveResumeMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("User not authenticated");
      if (!resumeData.personal_info.full_name.trim()) {
        throw new Error(T("Please enter your full name before saving", "Shkruaj emrin e plotë para se ta ruash"));
      }
      const title = `${resumeData.personal_info.full_name.trim()} ${sq ? "CV" : "Resume"}`;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const payload = { ...resumeData, template: selectedTemplate } as any;

      if (resumeId) {
        const { data, error } = await supabase.from("resumes")
          .update({ title, data: payload, updated_at: new Date().toISOString() })
          .eq("id", resumeId).eq("user_id", user.id).select().single();
        if (error) throw error;
        return data;
      }
      // A second click within 5 minutes updates the CV just created instead of duplicating it
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
      const { data: recent } = await supabase.from("resumes").select("id")
        .eq("user_id", user.id).eq("title", title).gte("created_at", fiveMinutesAgo).eq("is_active", true).limit(1);
      if (recent && recent.length > 0) {
        const { data, error } = await supabase.from("resumes")
          .update({ data: payload, updated_at: new Date().toISOString() }).eq("id", recent[0].id).select().single();
        if (error) throw error;
        return data;
      }
      const { data, error } = await supabase.from("resumes")
        .insert([{ user_id: user.id, template_id: templateIsUuid ? templateParam : null, title, data: payload }])
        .select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      toast({ title: resumeId ? T("CV updated", "CV u përditësua") : T("CV saved", "CV u ruajt") });
      setIsDirty(false);
      queryClient.invalidateQueries({ queryKey: ["user-resumes"] });
      queryClient.invalidateQueries({ queryKey: ["resume", resumeId] });
      if (!resumeId && data) navigate(`/resume-builder?id=${data.id}`, { replace: true });
    },
    onError: (error: Error) => {
      toast({ title: T("Error saving CV", "Gabim gjatë ruajtjes"), description: error.message, variant: "destructive" });
    },
  });

  const aiContext = () => ({
    full_name: resumeData.personal_info.full_name,
    headline: resumeData.headline,
    summary: resumeData.summary,
    skills: resumeData.skills,
    experience: resumeData.experience.map((e) => ({
      position: e.position, company: e.company, start_date: e.start_date,
      end_date: e.current ? "" : e.end_date, description: [e.description, ...e.achievements].filter(Boolean).join(" "),
    })),
    education: resumeData.education.map((e) => ({ degree: e.degree, field: e.field, institution: e.institution })),
  });

  async function runAI<T>(type: string, key: string, context: Record<string, unknown>): Promise<T | null> {
    setAiLoadingKey(key);
    try {
      const result = await callFunction<T>("enhance-resume", { type, context, language: lang });
      return result;
    } catch (error) {
      toast({
        title: T("AI assistant", "Asistenti AI"),
        description: error instanceof Error ? error.message : T("Something went wrong. Please try again.", "Diçka shkoi keq. Provo përsëri."),
        variant: "destructive",
      });
      return null;
    } finally {
      setAiLoadingKey(null);
    }
  }

  const aiSummary = async () => {
    const r = await runAI<{ summary: string }>("summary", "summary", aiContext());
    if (r?.summary) {
      updateResume((prev) => ({ ...prev, summary: r.summary }));
      toast({ title: T("Summary written", "Përmbledhja u shkrua"), description: T("Read it and adjust anything that isn't accurate.", "Lexoje dhe ndrysho çdo gjë që nuk është e saktë.") });
    }
  };

  const aiBullets = async (index: number) => {
    const e = resumeData.experience[index];
    const r = await runAI<{ bullets: string[] }>("work_experience", `experience-${index}`, {
      ...aiContext(), position: e.position, company: e.company, description: e.description, achievements: e.achievements,
    });
    if (r?.bullets?.length) {
      setExp(index, { achievements: r.bullets });
      toast({ title: T("Bullet points written", "Pikat u shkruan"), description: T("Check every fact, and add real numbers where you have them.", "Kontrollo çdo fakt dhe shto numra të vërtetë kur i ke.") });
    }
  };

  const aiSkills = async () => {
    const r = await runAI<{ skills: string[] }>("skills", "skills", aiContext());
    if (r?.skills?.length) {
      updateResume((prev) => ({ ...prev, skills: Array.from(new Set([...prev.skills, ...r.skills])) }));
      toast({ title: T(`${r.skills.length} skills added`, `U shtuan ${r.skills.length} aftësi`), description: T("Remove any that don't apply to you.", "Hiq ato që nuk të përkasin.") });
    }
  };

  const hasContent = () =>
    !!(resumeData.personal_info.full_name || resumeData.summary || resumeData.experience.length || resumeData.education.length);

  const importCV = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) {
      toast({ title: T("File too large", "Skedari është shumë i madh"), description: T("Upload a file smaller than 5 MB.", "Ngarko një skedar më të vogël se 5 MB."), variant: "destructive" });
      return;
    }
    if (hasContent() && !window.confirm(T("Replace what you have typed with the content of this CV?", "Të zëvendësohet ajo që ke shkruar me përmbajtjen e këtij CV-je?"))) return;
    setImporting(true);
    try {
      const fileBase64 = await fileToBase64(file);
      const { parsedData } = await callFunction<{ parsedData: Partial<ResumeData> }>("parse-resume", {
        fileBase64, fileName: file.name, mimeType: file.type, language: lang,
      });
      updateResume((prev) => {
        const next = normalize({ ...parsedData, cv_language: prev.cv_language, accent: prev.accent }, lang);
        next.personal_info.photo = prev.personal_info.photo;
        return next;
      });
      toast({ title: T("CV imported", "CV u importua"), description: T("Check each section, then save.", "Kontrollo çdo seksion, pastaj ruaje.") });
    } catch (error) {
      toast({ title: T("Import failed", "Importi dështoi"), description: error instanceof Error ? error.message : "", variant: "destructive" });
    } finally {
      setImporting(false);
    }
  };

  const onPhoto = async (file: File) => {
    if (!file.type.startsWith("image/")) return;
    try {
      setInfo("photo", await resizePhoto(file));
    } catch {
      toast({ title: T("Couldn't read this image", "Nuk mund ta lexojmë këtë foto"), variant: "destructive" });
    }
  };

  const addSkill = (raw: string) => {
    const items = raw.split(",").map((s) => s.trim()).filter(Boolean);
    if (!items.length) return;
    updateResume((prev) => ({ ...prev, skills: Array.from(new Set([...prev.skills, ...items])) }));
    setSkillDraft("");
  };
  const removeSkill = (skill: string) =>
    updateResume((prev) => {
      const levels = { ...(prev.skill_levels ?? {}) };
      delete levels[skill];
      return { ...prev, skills: prev.skills.filter((s) => s !== skill), skill_levels: levels };
    });
  const setSkillLevel = (skill: string, level: number) =>
    updateResume((prev) => {
      const levels = { ...(prev.skill_levels ?? {}) };
      if (level) levels[skill] = level; else delete levels[skill];
      return { ...prev, skill_levels: levels };
    });

  const languageRows = resumeData.languages.map((entry) => {
    const m = /^(.*?)\s*\(([^)]+)\)$/.exec(entry);
    return { name: m ? m[1] : entry, level: m ? m[2] : "" };
  });
  const setLanguages = (rows: { name: string; level: string }[]) =>
    updateResume((prev) => ({ ...prev, languages: rows.map((r) => (r.level ? `${r.name.trim()} (${r.level})` : r.name.trim())) }));

  const exportToPDF = async () => {
    if (!resumeData.personal_info.full_name.trim()) {
      toast({ title: T("Add your name first", "Shto emrin tënd fillimisht"), variant: "destructive" });
      return;
    }
    const el = previewRef.current;
    if (!el) return;
    setExporting(true);
    try {
      await printResume(el, `${resumeData.personal_info.full_name.trim()} CV`);
      toast({
        title: T("Save your PDF", "Ruaje PDF-në"),
        description: T('In the print window choose "Save as PDF" as the destination.', 'Te dritarja e printimit zgjidh "Save as PDF" si destinacion.'),
      });
    } catch (e) {
      toast({ title: T("Export failed", "Eksporti dështoi"), description: e instanceof Error ? e.message : "", variant: "destructive" });
    } finally {
      setExporting(false);
    }
  };

  const aiButton = (key: string, label: string, onClick: () => void, disabled = false) => (
    <Button variant="outline" size="sm" disabled={aiLoadingKey !== null || disabled} onClick={onClick}>
      {aiLoadingKey === key ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
      {aiLoadingKey === key ? T("Writing...", "Duke shkruar...") : label}
    </Button>
  );

  return (
    <div className="min-h-screen bg-background">
      <Navigation />

      <div className="bg-gradient-to-br from-background via-background to-primary/5 min-h-screen">
        <div className="container mx-auto px-4 py-8">
          <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h1 className="text-3xl font-bold">{resumeId ? T("Edit CV", "Ndrysho CV-në") : T("AI CV Builder", "Krijuesi i CV-së me AI")}</h1>
              <p className="text-muted-foreground">
                {resumeLoading ? T("Loading...", "Duke u ngarkuar...") : `${T("Template", "Modeli")}: ${currentTemplate.label}`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                ref={importInput}
                type="file"
                accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) importCV(f); }}
              />
              {aiEnabled && (
                <Button variant="outline" onClick={() => importInput.current?.click()} disabled={importing}>
                  {importing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                  {importing ? T("Reading your CV...", "Duke lexuar CV-në...") : T("Import existing CV", "Importo CV ekzistuese")}
                </Button>
              )}
              <Button variant="outline" onClick={() => navigate("/my-resumes")}>{T("My CVs", "CV-të e mia")}</Button>
              <Button onClick={() => saveResumeMutation.mutate()} disabled={saveResumeMutation.isPending || resumeLoading}>
                {saveResumeMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                {resumeId ? T("Update", "Përditëso") : T("Save", "Ruaj")}
              </Button>
              <Button variant="outline" onClick={exportToPDF} disabled={resumeLoading || exporting}>
                {exporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                {T("Download PDF", "Shkarko PDF")}
              </Button>
            </div>
          </div>

          {isDirty && (
            <div className="mb-6 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
              {T("You have unsaved changes.", "Ke ndryshime të paruajtura.")}
            </div>
          )}

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            <div>
              <Tabs defaultValue="personal" className="w-full">
                <TabsList className="grid w-full grid-cols-4">
                  <TabsTrigger value="personal">{T("Personal", "Të dhënat")}</TabsTrigger>
                  <TabsTrigger value="experience">{T("Experience", "Përvoja")}</TabsTrigger>
                  <TabsTrigger value="education">{T("Education", "Arsimimi")}</TabsTrigger>
                  <TabsTrigger value="skills">{T("Skills", "Aftësitë")}</TabsTrigger>
                </TabsList>

                <TabsContent value="personal" className="space-y-4">
                  <Card>
                    <CardHeader><CardTitle>{T("Personal information", "Të dhënat personale")}</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                      <div className="flex items-center gap-4">
                        <div className="h-20 w-20 shrink-0 overflow-hidden rounded-full border bg-muted">
                          {resumeData.personal_info.photo ? (
                            <img src={resumeData.personal_info.photo} alt="" className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-muted-foreground"><ImagePlus className="h-6 w-6" /></div>
                          )}
                        </div>
                        <div className="space-y-1">
                          <input ref={photoInput} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onPhoto(f); }} />
                          <div className="flex gap-2">
                            <Button variant="outline" size="sm" onClick={() => photoInput.current?.click()}>
                              {resumeData.personal_info.photo ? T("Change photo", "Ndrysho foton") : T("Add photo", "Shto foto")}
                            </Button>
                            {resumeData.personal_info.photo && (
                              <Button variant="ghost" size="sm" onClick={() => setInfo("photo", undefined)}>{T("Remove", "Hiq")}</Button>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {currentTemplate.photo
                              ? T("Optional. Shown on this template.", "Opsionale. Shfaqet në këtë model.")
                              : T("Optional. This template doesn't show a photo.", "Opsionale. Ky model nuk shfaq foto.")}
                          </p>
                        </div>
                      </div>
                      <div>
                        <Label htmlFor="full_name">{T("Full name", "Emri i plotë")} *</Label>
                        <Input id="full_name" value={resumeData.personal_info.full_name} onChange={(e) => setInfo("full_name", e.target.value)} />
                      </div>
                      <div>
                        <Label htmlFor="headline">{T("Job title / headline", "Titulli profesional")}</Label>
                        <Input id="headline" placeholder={T("e.g. Senior Accountant", "p.sh. Kontabiliste e Lartë")} value={resumeData.headline ?? ""} onChange={(e) => updateResume((prev) => ({ ...prev, headline: e.target.value }))} />
                      </div>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <Label htmlFor="email">Email</Label>
                          <Input id="email" type="email" value={resumeData.personal_info.email} onChange={(e) => setInfo("email", e.target.value)} />
                        </div>
                        <div>
                          <Label htmlFor="phone">{T("Phone", "Telefoni")}</Label>
                          <Input id="phone" value={resumeData.personal_info.phone} onChange={(e) => setInfo("phone", e.target.value)} />
                        </div>
                        <div>
                          <Label htmlFor="location">{T("City", "Qyteti")}</Label>
                          <Input id="location" placeholder="Tiranë, Shqipëri" value={resumeData.personal_info.location} onChange={(e) => setInfo("location", e.target.value)} />
                        </div>
                        <div>
                          <Label htmlFor="linkedin">LinkedIn</Label>
                          <Input id="linkedin" value={resumeData.personal_info.linkedin} onChange={(e) => setInfo("linkedin", e.target.value)} />
                        </div>
                      </div>
                      <div>
                        <Label htmlFor="portfolio">{T("Website / portfolio", "Faqja / portofoli")}</Label>
                        <Input id="portfolio" value={resumeData.personal_info.portfolio} onChange={(e) => setInfo("portfolio", e.target.value)} />
                      </div>
                      <div>
                        <Label htmlFor="summary">{T("Professional summary", "Përmbledhje profesionale")}</Label>
                        <Textarea id="summary" rows={4} value={resumeData.summary} onChange={(e) => updateResume((prev) => ({ ...prev, summary: e.target.value }))} />
                        {aiEnabled && isOn(aiSettings, "resume_ai_summary_enabled") && (
                          <div className="mt-2">
                            {aiButton("summary", resumeData.summary ? T("Improve with AI", "Përmirëso me AI") : T("Write with AI", "Shkruaj me AI"), aiSummary,
                              !resumeData.headline && !resumeData.experience.length && !resumeData.summary)}
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="experience" className="space-y-4">
                  <Card>
                    <CardHeader><CardTitle>{T("Work experience", "Përvoja e punës")}</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                      {resumeData.experience.length === 0 && (
                        <p className="text-sm text-muted-foreground">{T("Add your most recent job first.", "Shto fillimisht punën më të fundit.")}</p>
                      )}
                      {resumeData.experience.map((exp, index) => (
                        <div key={index} className="space-y-3 rounded-lg border p-4">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium text-muted-foreground">{T("Job", "Puna")} {index + 1}</span>
                            <div className="flex">
                              <Button variant="ghost" size="icon" aria-label={T("Move up", "Lëviz lart")} disabled={index === 0} onClick={() => moveExp(index, -1)}><ChevronUp className="h-4 w-4" /></Button>
                              <Button variant="ghost" size="icon" aria-label={T("Move down", "Lëviz poshtë")} disabled={index === resumeData.experience.length - 1} onClick={() => moveExp(index, 1)}><ChevronDown className="h-4 w-4" /></Button>
                              <Button variant="ghost" size="icon" aria-label={T("Remove job", "Hiq punën")} onClick={() => updateResume((prev) => ({ ...prev, experience: prev.experience.filter((_, i) => i !== index) }))}>
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </div>
                          </div>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <Input placeholder={T("Job title", "Pozicioni")} value={exp.position} onChange={(e) => setExp(index, { position: e.target.value })} />
                            <Input placeholder={T("Company", "Kompania")} value={exp.company} onChange={(e) => setExp(index, { company: e.target.value })} />
                          </div>
                          <Input placeholder={T("City (optional)", "Qyteti (opsionale)")} value={exp.location ?? ""} onChange={(e) => setExp(index, { location: e.target.value })} />
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <Label className="text-xs text-muted-foreground">{T("Start", "Fillimi")}</Label>
                              <Input type="month" value={exp.start_date} onChange={(e) => setExp(index, { start_date: e.target.value })} />
                            </div>
                            <div>
                              <Label className="text-xs text-muted-foreground">{T("End", "Mbarimi")}</Label>
                              <Input type="month" value={exp.current ? "" : exp.end_date} disabled={!!exp.current} onChange={(e) => setExp(index, { end_date: e.target.value, current: false })} />
                            </div>
                          </div>
                          <label className="flex items-center gap-2 text-sm">
                            <Checkbox checked={!!exp.current} onCheckedChange={(v) => setExp(index, { current: v === true, end_date: v === true ? "" : exp.end_date })} />
                            {T("I currently work here", "Punoj aktualisht këtu")}
                          </label>
                          <div>
                            <Label className="text-xs text-muted-foreground">{T("Short description (optional)", "Përshkrim i shkurtër (opsional)")}</Label>
                            <Textarea rows={2} value={exp.description} onChange={(e) => setExp(index, { description: e.target.value })} />
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">{T("Achievements, one per line", "Arritjet, një për rresht")}</Label>
                            <Textarea
                              rows={4}
                              placeholder={T("Grew sales by 20% in 2024", "Rrita shitjet me 20% në 2024")}
                              value={exp.achievements.join("\n")}
                              onChange={(e) => setExp(index, { achievements: e.target.value.split("\n") })}
                              onBlur={() => setExp(index, { achievements: exp.achievements.map((a) => a.trim()).filter(Boolean) })}
                            />
                          </div>
                          {aiEnabled && isOn(aiSettings, "resume_ai_experience_enabled") &&
                            aiButton(`experience-${index}`, exp.achievements.length ? T("Rewrite bullets with AI", "Rishkruaj pikat me AI") : T("Write bullets with AI", "Shkruaj pikat me AI"),
                              () => aiBullets(index), !exp.position && !exp.company)}
                        </div>
                      ))}
                      <Button onClick={() => updateResume((prev) => ({ ...prev, experience: [...prev.experience, emptyExperience()] }))} variant="outline" className="w-full">
                        <Plus className="mr-2 h-4 w-4" /> {T("Add job", "Shto punë")}
                      </Button>
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="education" className="space-y-4">
                  <Card>
                    <CardHeader><CardTitle>{T("Education", "Arsimimi")}</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                      {resumeData.education.map((edu, index) => (
                        <div key={index} className="space-y-3 rounded-lg border p-4">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium text-muted-foreground">{T("Education", "Arsimimi")} {index + 1}</span>
                            <Button variant="ghost" size="icon" aria-label={T("Remove", "Hiq")} onClick={() => updateResume((prev) => ({ ...prev, education: prev.education.filter((_, i) => i !== index) }))}>
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                          <Input placeholder={T("School or university", "Shkolla ose universiteti")} value={edu.institution} onChange={(e) => setEdu(index, { institution: e.target.value })} />
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <Input placeholder={T("Degree (e.g. BSc, MSc)", "Diploma (p.sh. Bachelor, Master)")} value={edu.degree} onChange={(e) => setEdu(index, { degree: e.target.value })} />
                            <Input placeholder={T("Field of study", "Fusha e studimit")} value={edu.field} onChange={(e) => setEdu(index, { field: e.target.value })} />
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            <div>
                              <Label className="text-xs text-muted-foreground">{T("Start", "Fillimi")}</Label>
                              <Input type="month" value={edu.start_date} onChange={(e) => setEdu(index, { start_date: e.target.value })} />
                            </div>
                            <div>
                              <Label className="text-xs text-muted-foreground">{T("End", "Mbarimi")}</Label>
                              <Input type="month" value={edu.end_date} onChange={(e) => setEdu(index, { end_date: e.target.value })} />
                            </div>
                            <div>
                              <Label className="text-xs text-muted-foreground">{T("Grade", "Mesatarja")}</Label>
                              <Input placeholder="9.2/10" value={edu.gpa} onChange={(e) => setEdu(index, { gpa: e.target.value })} />
                            </div>
                          </div>
                        </div>
                      ))}
                      <Button
                        onClick={() => updateResume((prev) => ({ ...prev, education: [...prev.education, { institution: "", degree: "", field: "", start_date: "", end_date: "", gpa: "" }] }))}
                        variant="outline" className="w-full"
                      >
                        <Plus className="mr-2 h-4 w-4" /> {T("Add education", "Shto arsimim")}
                      </Button>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader><CardTitle>{T("Certifications", "Certifikatat")}</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                      {resumeData.certifications.map((cert, index) => (
                        <div key={index} className="grid grid-cols-1 gap-2 rounded-lg border p-4 sm:grid-cols-[1fr_1fr_130px_auto]">
                          <Input placeholder={T("Certificate", "Certifikata")} value={cert.name} onChange={(e) => setCert(index, { name: e.target.value })} />
                          <Input placeholder={T("Issued by", "Lëshuar nga")} value={cert.issuer} onChange={(e) => setCert(index, { issuer: e.target.value })} />
                          <Input type="month" value={cert.date} onChange={(e) => setCert(index, { date: e.target.value })} />
                          <Button variant="ghost" size="icon" aria-label={T("Remove", "Hiq")} onClick={() => updateResume((prev) => ({ ...prev, certifications: prev.certifications.filter((_, i) => i !== index) }))}>
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      ))}
                      <Button onClick={() => updateResume((prev) => ({ ...prev, certifications: [...prev.certifications, { name: "", issuer: "", date: "" }] }))} variant="outline" className="w-full">
                        <Plus className="mr-2 h-4 w-4" /> {T("Add certification", "Shto certifikatë")}
                      </Button>
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="skills" className="space-y-4">
                  <Card>
                    <CardHeader><CardTitle>{T("Skills", "Aftësitë")}</CardTitle></CardHeader>
                    <CardContent className="space-y-3">
                      <div className="flex gap-2">
                        <Input
                          placeholder={T("Type a skill and press Enter", "Shkruaj një aftësi dhe shtyp Enter")}
                          value={skillDraft}
                          onChange={(e) => setSkillDraft(e.target.value)}
                          onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addSkill(skillDraft); } }}
                        />
                        <Button variant="outline" onClick={() => addSkill(skillDraft)}><Plus className="h-4 w-4" /></Button>
                      </div>
                      {resumeData.skills.length > 0 && (
                        <div className="divide-y rounded-lg border">
                          {resumeData.skills.map((skill) => {
                            const lv = resumeData.skill_levels?.[skill] ?? 0;
                            return (
                              <div key={skill} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                                <span className="truncate">{skill}</span>
                                <div className="flex items-center gap-1">
                                  {[1, 2, 3, 4, 5].map((n) => (
                                    <button
                                      key={n}
                                      type="button"
                                      aria-label={`${skill}: ${n}/5`}
                                      onClick={() => setSkillLevel(skill, lv === n ? 0 : n)}
                                      className={`h-3 w-3 rounded-full border ${n <= lv ? "border-primary bg-primary" : "border-muted-foreground/40"}`}
                                    />
                                  ))}
                                  <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={T("Remove", "Hiq")} onClick={() => removeSkill(skill)}>
                                    <X className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {T("Ratings are optional. Templates with skill bars show them; others show the list.", "Vlerësimi është opsional. Modelet me shirita e shfaqin; të tjerët shfaqin listën.")}
                      </p>
                      {aiEnabled && isOn(aiSettings, "resume_ai_skills_enabled") && aiButton("skills", T("Suggest skills with AI", "Sugjero aftësi me AI"), aiSkills)}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader><CardTitle>{T("Languages", "Gjuhët")}</CardTitle></CardHeader>
                    <CardContent className="space-y-2">
                      {languageRows.map((row, i) => (
                        <div key={i} className="flex gap-2">
                          <Input placeholder={T("Language", "Gjuha")} value={row.name} onChange={(e) => setLanguages(languageRows.map((r, j) => (j === i ? { ...r, name: e.target.value } : r)))} />
                          <select
                            className="h-10 rounded-md border bg-background px-2 text-sm"
                            value={row.level}
                            onChange={(e) => setLanguages(languageRows.map((r, j) => (j === i ? { ...r, level: e.target.value } : r)))}
                            aria-label={T("Level", "Niveli")}
                          >
                            <option value="">{T("Level", "Niveli")}</option>
                            {LANGUAGE_LEVELS.map((l) => <option key={l} value={l}>{l === "Native" ? T("Native", "Amtare") : l}</option>)}
                          </select>
                          <Button variant="ghost" size="icon" aria-label={T("Remove", "Hiq")} onClick={() => setLanguages(languageRows.filter((_, j) => j !== i))}>
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      ))}
                      <Button variant="outline" className="w-full" onClick={() => setLanguages([...languageRows, { name: "", level: "" }])}>
                        <Plus className="mr-2 h-4 w-4" /> {T("Add language", "Shto gjuhë")}
                      </Button>
                    </CardContent>
                  </Card>
                </TabsContent>
              </Tabs>
            </div>

            <div>
              <Card className="sticky top-4">
                <CardHeader className="space-y-3">
                  <div className="flex flex-row items-center justify-between gap-2">
                    <CardTitle className="text-base sm:text-lg">{T("Preview", "Pamja")}: {currentTemplate.label}</CardTitle>
                    <Button variant="outline" size="sm" onClick={() => setTemplateSelectorOpen(true)}>
                      <Palette className="mr-2 h-4 w-4" /> {T("Change template", "Ndrysho modelin")}
                    </Button>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-sm">
                    <div className="flex items-center gap-2">
                      <span className="text-muted-foreground">{T("Colour", "Ngjyra")}</span>
                      {currentTemplate.accents.map((c, i) => {
                        const active = (resumeData.accent?.toLowerCase() ?? currentTemplate.accents[0].toLowerCase()) === c.toLowerCase();
                        return (
                          <button
                            key={c}
                            type="button"
                            aria-label={`${T("Colour", "Ngjyra")} ${i + 1}`}
                            onClick={() => updateResume((prev) => ({ ...prev, accent: c }))}
                            className={`h-6 w-6 rounded-full border-2 ${active ? "border-foreground" : "border-transparent"}`}
                            style={{ background: c }}
                          />
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-muted-foreground">{T("CV language", "Gjuha e CV-së")}</span>
                      <div className="flex overflow-hidden rounded-md border">
                        {(["sq", "en"] as CvLanguage[]).map((l) => (
                          <button
                            key={l}
                            type="button"
                            onClick={() => updateResume((prev) => ({ ...prev, cv_language: l }))}
                            className={`px-2.5 py-1 text-xs font-medium ${lang === l ? "bg-primary text-primary-foreground" : "bg-background"}`}
                          >
                            {l === "sq" ? "Shqip" : "English"}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="max-h-[820px] overflow-auto bg-muted p-4">
                    <ScaledPreview innerRef={previewRef} pageLabel={T("Page", "Faqja")}>
                      {renderResumeTemplate(selectedTemplate, resumeData)}
                    </ScaledPreview>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </div>

      <TemplateSelector
        open={templateSelectorOpen}
        onOpenChange={setTemplateSelectorOpen}
        onSelectTemplate={(slug) => {
          setSelectedTemplate(slug);
          updateResume((prev) => ({ ...prev, accent: undefined }));
          setTemplateSelectorOpen(false);
        }}
        currentTemplate={selectedTemplate}
        resumeData={resumeData}
      />
    </div>
  );
}
