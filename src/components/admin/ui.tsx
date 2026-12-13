// Shared building blocks for the redesigned admin (see the Admin boards in the
// "Jobs.al Redesign" Claude Design canvas). Keeps every admin page on one look.
import type { ReactNode } from "react";
import { Link } from "@/lib/router";
import { cn } from "@/lib/utils";

export function AdminPage({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mx-auto flex max-w-[1240px] flex-col gap-5 px-4 pb-12 pt-7 sm:px-8", className)}>{children}</div>;
}

export function PageHeader({ title, sub, actions }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display text-[30px] font-bold leading-tight tracking-[-0.8px] text-ink sm:text-[38px]">{title}</h1>
        {sub && <p className="mt-1.5 max-w-[680px] text-[15px] text-muted-foreground">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>;
}

export function StatCard({ label, value, hint, active, onClick, to }: { label: string; value: ReactNode; hint?: ReactNode; active?: boolean; onClick?: () => void; to?: string }) {
  const cls = cn(
    "flex flex-col gap-1.5 rounded-[18px] border bg-white px-5 py-[18px] text-left transition-[border-color,box-shadow]",
    active ? "border-ink shadow-[inset_0_0_0_1px_#16181D]" : "border-border",
    (onClick || to) && "hover:border-[#CFCBC4]",
  );
  const body = (<>
    <span className="text-[13px] text-muted-foreground">{label}</span>
    <strong className="font-display text-[28px] leading-none tracking-[-0.5px] text-ink sm:text-[30px]">{value}</strong>
    {hint !== undefined && <small className="text-[13px] text-muted-foreground">{hint}</small>}
  </>);
  if (to) return <Link to={to} className={cls}>{body}</Link>;
  if (onClick) return <button type="button" onClick={onClick} aria-pressed={active} className={cls}>{body}</button>;
  return <div className={cls}>{body}</div>;
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn("overflow-hidden rounded-[18px] border border-border bg-white", className)}>{children}</section>;
}

export function CardHead({ title, right, className }: { title: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-2 px-5 pt-[18px]", className)}>
      <h2 className="font-display text-lg font-bold text-ink">{title}</h2>
      {right && <div className="text-[13px] text-muted-foreground">{right}</div>}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { key: NoInfer<T>; label: string; count?: number | null }[]; value: T; onChange: (v: NoInfer<T>) => void }) {
  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-border px-2 [scrollbar-width:none]">
      {tabs.map((t) => (
        <button key={t.key} type="button" onClick={() => onChange(t.key)} aria-pressed={value === t.key}
          className={cn("-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-3 text-sm font-semibold",
            value === t.key ? "border-ink text-ink" : "border-transparent text-muted-foreground hover:text-ink")}>
          {t.label}
          {t.count !== undefined && t.count !== null && <span className="rounded-full bg-[#F1EFEB] px-[7px] py-px text-xs font-semibold text-[#4A4F59]">{t.count}</span>}
        </button>
      ))}
    </nav>
  );
}

export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2.5 px-4 py-3.5">{children}</div>;
}

export const inputCls = "h-[38px] rounded-[10px] border border-border bg-white px-3 text-sm text-ink outline-none placeholder:text-muted-foreground focus:border-ink";

const TONES = {
  green: "bg-[#E3F2EA] text-[#1E6B47]",
  amber: "bg-[#FFF3DF] text-[#8A5300]",
  red: "bg-[#FDE7E8] text-[#A8141F]",
  gray: "bg-[#F1EFEB] text-[#4A4F59]",
  blue: "bg-[#E2ECF8] text-[#1F5FA8]",
  purple: "bg-[#ECE6F7] text-[#5B3FA0]",
  ink: "bg-ink text-white",
} as const;
export type Tone = keyof typeof TONES;
export function Tag({ tone = "gray", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-[3px] text-xs font-semibold", TONES[tone], className)}>{children}</span>;
}

const AV = [["#E3F2EA", "#1E6B47"], ["#FBEFD9", "#9A5B00"], ["#FBE3EA", "#A3123A"], ["#E2ECF8", "#1F5FA8"], ["#ECE6F7", "#5B3FA0"], ["#F1EFEB", "#4A4F59"]];
export function initials(name?: string | null) {
  return (name || "?").split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
}
export function Avatar({ name, size = 36, src, square = false }: { name?: string | null; size?: number; src?: string | null; square?: boolean }) {
  let h = 0;
  const s = name || "?";
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  const [bg, fg] = AV[h % AV.length];
  return (
    <span className={cn("grid shrink-0 place-items-center overflow-hidden font-bold", square ? "rounded-[8px]" : "rounded-[10px]")}
      style={{ width: size, height: size, background: bg, color: fg, fontSize: Math.round(size * 0.36) }}>
      {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : initials(name)}
    </span>
  );
}

export function Who({ name, sub, src }: { name: ReactNode; sub?: ReactNode; src?: string | null }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar name={typeof name === "string" ? name : undefined} src={src} />
      <div className="min-w-0">
        <strong className="block truncate text-sm text-ink">{name}</strong>
        {sub && <span className="block truncate text-[13px] text-muted-foreground">{sub}</span>}
      </div>
    </div>
  );
}

export const th = "px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-[0.04em] text-muted-foreground whitespace-nowrap";
export const td = "px-4 py-3 align-middle text-sm";
export const tableCls = "w-full border-collapse";
export const theadCls = "bg-[#FBFAF8]";
export const trCls = "border-t border-border hover:bg-[#FCFBF9]";

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <strong className="font-display text-lg text-ink">{title}</strong>
      {children && <p className="max-w-[460px] text-sm text-muted-foreground">{children}</p>}
      {action}
    </div>
  );
}

export function Pager({ page, pages, total, from, to, onPage }: { page: number; pages: number; total: number; from: number; to: number; onPage: (p: number) => void }) {
  if (total === 0) return null;
  return (
    <div className="flex items-center justify-between border-t border-border px-4 py-3 text-[13px] text-muted-foreground">
      <span>{from} to {to} of {total}</span>
      <span className="flex gap-1.5">
        <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className="h-8 rounded-lg border border-border bg-white px-3 font-semibold text-ink disabled:opacity-40">Previous</button>
        <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} className="h-8 rounded-lg border border-border bg-white px-3 font-semibold text-ink disabled:opacity-40">Next</button>
      </span>
    </div>
  );
}

export function BulkBar({ count, children, onClear }: { count: number; children: ReactNode; onClear: () => void }) {
  if (!count) return null;
  return (
    <div className="mx-4 mb-3 flex flex-wrap items-center gap-3 rounded-xl bg-ink px-4 py-2.5 text-sm text-white">
      <strong>{count} selected</strong>
      <button type="button" onClick={onClear} className="text-[13px] text-white/70 hover:text-white">Clear</button>
      <span className="flex-1" />
      {children}
    </div>
  );
}
export const bulkBtn = "inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#4A4F59] px-3 text-[13px] font-semibold text-white hover:bg-white/10";

export const btn = "inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-[10px] border border-border bg-white px-4 text-sm font-semibold text-ink hover:border-[#CFCBC4] disabled:opacity-50";
export const btnPrimary = "inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-[10px] bg-ink px-4 text-sm font-semibold text-white hover:bg-ink/90 disabled:opacity-50";
export const btnSm = "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-white px-3 text-[13px] font-semibold text-ink hover:border-[#CFCBC4] disabled:opacity-50";

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: { key: NoInfer<T>; label: string }[]; onChange: (v: NoInfer<T>) => void }) {
  return (
    <span className="inline-flex rounded-xl border border-border bg-white p-[3px]">
      {options.map((o) => (
        <button key={o.key} type="button" onClick={() => onChange(o.key)} aria-pressed={value === o.key}
          className={cn("h-8 rounded-[9px] px-3 text-[13px] font-semibold", value === o.key ? "bg-ink text-white" : "text-[#4A4F59] hover:text-ink")}>{o.label}</button>
      ))}
    </span>
  );
}

export const fmtDay = (v?: string | null) => (v ? new Date(v).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
export function ago(v?: string | null) {
  if (!v) return "";
  const d = Math.floor((Date.now() - Date.parse(v)) / 86400000);
  if (d <= 0) return "today";
  if (d === 1) return "yesterday";
  if (d < 7) return `${d} days ago`;
  if (d < 30) return `${Math.floor(d / 7)} week${d < 14 ? "" : "s"} ago`;
  if (d < 365) return `${Math.floor(d / 30)} month${d < 60 ? "" : "s"} ago`;
  return `${Math.floor(d / 365)} year${d < 730 ? "" : "s"} ago`;
}
