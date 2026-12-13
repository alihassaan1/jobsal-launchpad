import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Image as ImageIcon, Code2, Loader2 } from "lucide-react";
import { format } from "date-fns";
import { R2ImageUpload } from "@/components/R2ImageUpload";
import { BANNER_PLACEMENTS, embedDocument, placementInfo, type BannerPlacement, type SiteBanner } from "@/lib/banners";

type Form = {
  id?: string;
  name: string;
  kind: "image" | "embed";
  placement: BannerPlacement;
  image_url: string;
  mobile_image_url: string;
  link_url: string;
  alt_text: string;
  embed_code: string;
  embed_height: string;
  priority: string;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
  show_sponsored_label: boolean;
};

const EMPTY: Form = {
  name: "", kind: "image", placement: "home_top", image_url: "", mobile_image_url: "", link_url: "", alt_text: "",
  embed_code: "", embed_height: "", priority: "0", starts_at: "", ends_at: "", is_active: true, show_sponsored_label: true,
};

// <input type="datetime-local"> works in local time without a timezone.
const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);

function status(b: SiteBanner): { label: string; variant: "default" | "secondary" | "outline" | "destructive" } {
  const now = Date.now();
  if (!b.is_active) return { label: "Off", variant: "outline" };
  if (b.starts_at && new Date(b.starts_at).getTime() > now) return { label: "Scheduled", variant: "secondary" };
  if (b.ends_at && new Date(b.ends_at).getTime() <= now) return { label: "Ended", variant: "outline" };
  return { label: "Live", variant: "default" };
}

function Preview({ form }: { form: Form }) {
  const height = Number(form.embed_height) || placementInfo(form.placement)?.embedHeight || 250;
  if (form.kind === "image") {
    if (!form.image_url) return <p className="text-sm text-muted-foreground">Upload an image to see a preview.</p>;
    return <img src={form.image_url} alt={form.alt_text || form.name} className="w-full rounded-xl border" />;
  }
  if (!form.embed_code.trim()) return <p className="text-sm text-muted-foreground">Paste the widget code to see a preview.</p>;
  return (
    <iframe
      title="Widget preview"
      srcDoc={embedDocument(form.embed_code)}
      sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms"
      className="w-full rounded-xl border"
      style={{ height }}
    />
  );
}

export default function AdminBanners({ embedded = false }: { embedded?: boolean }) {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<"all" | BannerPlacement>("all");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(EMPTY);
  const [deleting, setDeleting] = useState<SiteBanner | null>(null);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const { data: banners = [], isLoading } = useQuery({
    queryKey: ["admin-site-banners"],
    queryFn: async () => {
      const { data, error } = await supabase.from("site_banners").select("*").order("placement").order("priority", { ascending: false }).order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as SiteBanner[];
    },
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["admin-site-banners"] });
    qc.invalidateQueries({ queryKey: ["site-slot"] });
  };

  const save = useMutation({
    mutationFn: async (f: Form) => {
      if (!f.name.trim()) throw new Error("Give the banner a name");
      if (f.kind === "image") {
        if (!f.image_url) throw new Error("Upload or paste an image");
        if (!/^https?:\/\//i.test(f.link_url)) throw new Error("The link must start with https://");
      } else if (!f.embed_code.trim()) {
        throw new Error("Paste the widget code");
      }
      if (f.starts_at && f.ends_at && new Date(f.ends_at) <= new Date(f.starts_at)) throw new Error("The end date must be after the start date");
      const row = {
        name: f.name.trim(),
        kind: f.kind,
        placement: f.placement,
        image_url: f.kind === "image" ? f.image_url.trim() : null,
        mobile_image_url: f.kind === "image" && f.mobile_image_url.trim() ? f.mobile_image_url.trim() : null,
        link_url: f.kind === "image" ? f.link_url.trim() : f.link_url.trim() || null,
        alt_text: f.alt_text.trim() || null,
        embed_code: f.kind === "embed" ? f.embed_code.trim() : null,
        embed_height: f.kind === "embed" && f.embed_height ? Math.min(1200, Math.max(50, Number(f.embed_height))) : null,
        priority: Number(f.priority) || 0,
        starts_at: fromLocalInput(f.starts_at),
        ends_at: fromLocalInput(f.ends_at),
        is_active: f.is_active,
        show_sponsored_label: f.show_sponsored_label,
      };
      const { error } = f.id
        ? await supabase.from("site_banners").update(row).eq("id", f.id)
        : await supabase.from("site_banners").insert(row);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(form.id ? "Banner updated" : "Banner added");
      setOpen(false);
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggle = useMutation({
    mutationFn: async (b: SiteBanner) => {
      const { error } = await supabase.from("site_banners").update({ is_active: !b.is_active }).eq("id", b.id);
      if (error) throw error;
    },
    onSuccess: refresh,
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("site_banners").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Banner deleted");
      setDeleting(null);
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const openNew = () => {
    setForm({ ...EMPTY, placement: filter === "all" ? "home_top" : filter });
    setOpen(true);
  };
  const openEdit = (b: SiteBanner) => {
    setForm({
      id: b.id, name: b.name, kind: b.kind, placement: b.placement,
      image_url: b.image_url ?? "", mobile_image_url: b.mobile_image_url ?? "", link_url: b.link_url ?? "",
      alt_text: b.alt_text ?? "", embed_code: b.embed_code ?? "", embed_height: b.embed_height ? String(b.embed_height) : "",
      priority: String(b.priority), starts_at: toLocalInput(b.starts_at), ends_at: toLocalInput(b.ends_at),
      is_active: b.is_active, show_sponsored_label: b.show_sponsored_label,
    });
    setOpen(true);
  };

  const shown = filter === "all" ? banners : banners.filter((b) => b.placement === filter);
  const info = placementInfo(form.placement);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        {!embedded ? <div>
          <h1 className="text-3xl font-bold">Banners</h1>
          <p className="text-muted-foreground">Image banners with a link, or affiliate widget code, shown across jobs.al.</p>
        </div> : <div>
          <h2 className="font-display text-xl font-bold text-ink">Banner spaces</h2>
          <p className="text-sm text-muted-foreground">Each space shows one banner at a time. The live banner with the highest priority wins; equal priorities take turns.</p>
        </div>}
        <Button onClick={openNew}><Plus className="mr-2 h-4 w-4" /> Add banner</Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">How priority works</CardTitle>
          <CardDescription>
            Each placement shows one banner at a time. The live banner with the highest priority wins. Banners with the same priority take turns, one per page view.
            Turn a banner off, or give it start and end dates, to control when it runs.
          </CardDescription>
        </CardHeader>
      </Card>

      <Tabs value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
        <TabsList className="flex h-auto flex-wrap">
          <TabsTrigger value="all">All ({banners.length})</TabsTrigger>
          {BANNER_PLACEMENTS.map((p) => (
            <TabsTrigger key={p.value} value={p.value}>
              {p.label} ({banners.filter((b) => b.placement === p.value).length})
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
          ) : shown.length === 0 ? (
            <div className="p-10 text-center text-muted-foreground">No banners here yet. Click "Add banner" to create one.</div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Banner</TableHead>
                    <TableHead>Placement</TableHead>
                    <TableHead className="text-right">Priority</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Runs</TableHead>
                    <TableHead className="text-right">Views</TableHead>
                    <TableHead className="text-right">Clicks</TableHead>
                    <TableHead className="text-right">CTR</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map((b) => {
                    const s = status(b);
                    const ctr = b.impressions ? ((b.clicks / b.impressions) * 100).toFixed(1) + "%" : "–";
                    return (
                      <TableRow key={b.id}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <div className="flex h-12 w-24 shrink-0 items-center justify-center overflow-hidden rounded border bg-muted">
                              {b.kind === "image" && b.image_url ? (
                                <img src={b.image_url} alt="" className="h-full w-full object-cover" />
                              ) : (
                                <Code2 className="h-5 w-5 text-muted-foreground" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="font-medium">{b.name}</div>
                              <div className="truncate text-xs text-muted-foreground max-w-[220px]">
                                {b.kind === "image" ? b.link_url : "Widget code"}
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>{placementInfo(b.placement)?.label ?? b.placement}</TableCell>
                        <TableCell className="text-right font-medium">{b.priority}</TableCell>
                        <TableCell><Badge variant={s.variant}>{s.label}</Badge></TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {b.starts_at ? format(new Date(b.starts_at), "d MMM yyyy") : "Now"} to {b.ends_at ? format(new Date(b.ends_at), "d MMM yyyy") : "no end"}
                        </TableCell>
                        <TableCell className="text-right">{b.impressions.toLocaleString()}</TableCell>
                        <TableCell className="text-right">{b.clicks.toLocaleString()}</TableCell>
                        <TableCell className="text-right">{ctr}</TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-2">
                            <Switch checked={b.is_active} onCheckedChange={() => toggle.mutate(b)} aria-label={b.is_active ? "Turn off" : "Turn on"} />
                            <Button variant="ghost" size="icon" aria-label="Edit" onClick={() => openEdit(b)}><Pencil className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" aria-label="Delete" onClick={() => setDeleting(b)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{form.id ? "Edit banner" : "Add banner"}</DialogTitle>
            <DialogDescription>Choose an image with a link, or paste the code an affiliate programme gave you.</DialogDescription>
          </DialogHeader>

          <div className="grid gap-5">
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant={form.kind === "image" ? "default" : "outline"} onClick={() => set("kind", "image")}>
                <ImageIcon className="mr-2 h-4 w-4" /> Image + link
              </Button>
              <Button type="button" variant={form.kind === "embed" ? "default" : "outline"} onClick={() => set("kind", "embed")}>
                <Code2 className="mr-2 h-4 w-4" /> Widget code
              </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="b-name">Name (only you see this)</Label>
                <Input id="b-name" placeholder="bazar.al December" value={form.name} onChange={(e) => set("name", e.target.value)} />
              </div>
              <div className="grid gap-2">
                <Label>Placement</Label>
                <Select value={form.placement} onValueChange={(v) => set("placement", v as BannerPlacement)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {BANNER_PLACEMENTS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
                  </SelectContent>
                </Select>
                {info && <p className="text-xs text-muted-foreground">{info.where}. Best size: {info.size}.</p>}
              </div>
            </div>

            {form.kind === "image" ? (
              <>
                <div className="grid gap-2">
                  <Label htmlFor="b-img">Image</Label>
                  <div className="flex gap-2">
                    <Input id="b-img" placeholder="https://... or upload" value={form.image_url} onChange={(e) => set("image_url", e.target.value)} />
                    {/* "misc" rather than "banners": ad blockers hide images from folders named banners or ads. */}
                    <R2ImageUpload folder="misc" label="Upload" onUploaded={(url) => set("image_url", url)} />
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="b-mimg">Mobile image (optional)</Label>
                  <div className="flex gap-2">
                    <Input id="b-mimg" placeholder="A taller version for phones, e.g. 600 × 300 px" value={form.mobile_image_url} onChange={(e) => set("mobile_image_url", e.target.value)} />
                    <R2ImageUpload folder="misc" label="Upload" onUploaded={(url) => set("mobile_image_url", url)} />
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="grid gap-2">
                    <Label htmlFor="b-link">Link</Label>
                    <Input id="b-link" placeholder="https://bazar.al" value={form.link_url} onChange={(e) => set("link_url", e.target.value)} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="b-alt">Image description (for screen readers)</Label>
                    <Input id="b-alt" placeholder="Buy and sell anything on bazar.al" value={form.alt_text} onChange={(e) => set("alt_text", e.target.value)} />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="grid gap-2">
                  <Label htmlFor="b-code">Widget code</Label>
                  <Textarea
                    id="b-code"
                    rows={7}
                    className="font-mono text-xs"
                    placeholder={'<a href="https://..."><img src="https://..."></a>\n<script src="https://..."></script>'}
                    value={form.embed_code}
                    onChange={(e) => set("embed_code", e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    The code runs in a sealed frame, so it can't read visitor logins or change the rest of the page. Links in it open in a new tab.
                  </p>
                </div>
                <div className="grid gap-2 sm:w-1/2">
                  <Label htmlFor="b-h">Height in px (optional)</Label>
                  <Input id="b-h" type="number" min={50} max={1200} placeholder={String(info?.embedHeight ?? 250)} value={form.embed_height} onChange={(e) => set("embed_height", e.target.value)} />
                </div>
              </>
            )}

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="grid gap-2">
                <Label htmlFor="b-pri">Priority</Label>
                <Input id="b-pri" type="number" value={form.priority} onChange={(e) => set("priority", e.target.value)} />
                <p className="text-xs text-muted-foreground">Higher shows first.</p>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="b-start">Start (optional)</Label>
                <Input id="b-start" type="datetime-local" value={form.starts_at} onChange={(e) => set("starts_at", e.target.value)} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="b-end">End (optional)</Label>
                <Input id="b-end" type="datetime-local" value={form.ends_at} onChange={(e) => set("ends_at", e.target.value)} />
              </div>
            </div>

            <div className="flex flex-wrap gap-6">
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={form.is_active} onCheckedChange={(v) => set("is_active", v)} /> Active
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={form.show_sponsored_label} onCheckedChange={(v) => set("show_sponsored_label", v)} /> Show "Sponsored" label
              </label>
            </div>

            <div className="grid gap-2">
              <Label>Preview</Label>
              <div className={form.placement === "job_detail_sidebar" ? "max-w-[300px]" : ""}>
                <Preview form={form} />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => save.mutate(form)} disabled={save.isPending}>
              {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {form.id ? "Save changes" : "Add banner"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{deleting?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the banner and its view and click counts. To pause it instead, turn it off.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleting && remove.mutate(deleting.id)}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
