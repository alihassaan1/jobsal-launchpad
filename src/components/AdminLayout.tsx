import { useAuth } from "@/contexts/AuthContext";
import { Outlet, useLocation } from "react-router-dom";
import { useNavigate, Link } from "@/lib/router";
import { ErrorBoundary } from "@/components/admin/ErrorBoundary";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  LayoutDashboard, BarChart3, Users, Building2, Briefcase, ClipboardList, DollarSign, Package, FileText,
  Megaphone, PenLine, Mail, Bot, Settings, LogOut, Search, ExternalLink, Menu, ChevronDown, Store, Wallet, TrendingUp, SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AdminLanguageProvider } from "@/contexts/LanguageContext";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import AdminSearch from "@/components/admin/AdminSearch";
import { cn } from "@/lib/utils";

type Icon = React.ComponentType<{ className?: string }>;
interface NavItem { title: string; url: string; icon: Icon; badge?: "verify"; sub?: { title: string; url: string }[] }
interface NavGroup { label?: string; icon?: Icon; items: NavItem[] }

// Matches the sidebar in the Admin board of the Jobs.al Redesign canvas.
// Pages that used to have their own menu entries live as sub-links under their section.
const NAV: NavGroup[] = [
  { items: [
    { title: "Overview", url: "/admin/dashboard", icon: LayoutDashboard },
    { title: "Analytics", url: "/admin/analytics", icon: BarChart3 },
  ] },
  { label: "Marketplace", icon: Store, items: [
    { title: "Users", url: "/admin/users", icon: Users },
    { title: "Companies", url: "/admin/companies", icon: Building2, badge: "verify" },
    { title: "Jobs", url: "/admin/jobs", icon: Briefcase },
    { title: "Applications", url: "/admin/applications", icon: ClipboardList },
  ] },
  { label: "Money", icon: Wallet, items: [
    { title: "Payments", url: "/admin/revenue", icon: DollarSign },
    { title: "Packages & offers", url: "/admin/subscriptions", icon: Package },
    { title: "Invoices", url: "/admin/invoices", icon: FileText, sub: [
      { title: "All invoices", url: "/admin/invoices" },
      { title: "Billing settings", url: "/admin/billing-settings" },
    ] },
    { title: "Ads & banners", url: "/admin/banners", icon: Megaphone, sub: [
      { title: "Banners", url: "/admin/banners" },
      { title: "Ad products", url: "/admin/ads" },
      { title: "Ad analytics", url: "/admin/ad-analytics" },
      { title: "Promo codes", url: "/admin/promo-codes" },
    ] },
  ] },
  { label: "Growth", icon: TrendingUp, items: [
    { title: "Blog", url: "/admin/blog", icon: PenLine, sub: [
      { title: "All posts", url: "/admin/blog" },
      { title: "Content generator", url: "/admin/content-generator" },
    ] },
    { title: "Emails & outreach", url: "/admin/emails", icon: Mail, sub: [
      { title: "Email campaigns", url: "/admin/emails" },
      { title: "Outreach agent", url: "/admin/marketing-agent" },
    ] },
    { title: "AI tools", url: "/admin/ai-agent", icon: Bot, sub: [
      { title: "AI agent", url: "/admin/ai-agent" },
      { title: "API logs", url: "/admin/ai-agent/logs" },
      { title: "AI analytics", url: "/admin/ai-agent/analytics" },
    ] },
  ] },
  { label: "System", icon: SlidersHorizontal, items: [
    { title: "Settings", url: "/admin/settings", icon: Settings, sub: [
      { title: "System settings", url: "/admin/settings" },
      { title: "CV builder", url: "/admin/resume-builder" },
      { title: "Documents", url: "/admin/documents" },
      { title: "Templates", url: "/admin/templates" },
    ] },
  ] },
];

const onPath = (path: string, url: string) => path === url || path.startsWith(url + "/");
const itemActive = (path: string, item: NavItem) =>
  (item.url === "/admin/dashboard" && (path === "/admin" || path === "/admin/")) ||
  (item.sub ? item.sub.some((s) => onPath(path, s.url)) : onPath(path, item.url));

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const { pathname } = useLocation();
  const { data: toVerify } = useQuery({
    queryKey: ["admin-companies-to-verify"],
    queryFn: async () => {
      const { count } = await supabase
        .from("companies")
        .select("id", { count: "exact", head: true })
        .eq("is_verified", false)
        .not("name", "ilike", "%(Draft)%");
      return count ?? 0;
    },
    staleTime: 60_000,
  });

  // One section open at a time, so the menu always fits the screen without a scrollbar.
  // The section holding the current page opens on its own.
  const activeGroup = NAV.findIndex((g) => g.label && g.items.some((i) => itemActive(pathname, i)));
  // On pages outside the sections (Overview, Analytics) Marketplace starts open, as the most used.
  const [open, setOpen] = useState<number>(activeGroup >= 0 ? activeGroup : 1);
  useEffect(() => { if (activeGroup >= 0) setOpen(activeGroup); }, [activeGroup]);

  const renderItem = (item: NavItem) => {
    const active = itemActive(pathname, item);
    const Icon = item.icon;
    return (
      <div key={item.title}>
        <Link
          to={item.url}
          onClick={onNavigate}
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex min-h-[38px] items-center gap-3 rounded-[10px] px-3 text-sm font-medium transition-colors",
            active ? "bg-ink text-white" : "text-[#33373F] hover:bg-[#F1EFEB]",
          )}
        >
          <Icon className="h-[18px] w-[18px] shrink-0" />
          <span className="truncate">{item.title}</span>
          {item.badge === "verify" && !!toVerify && (
            <span className={cn("ml-auto whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold", active ? "bg-white/15 text-white" : "bg-[#FFF3DF] text-[#8A5300]")}>
              {toVerify}
            </span>
          )}
        </Link>
        {item.sub && (
          <Slide open={active}>
            <div className="ml-[21px] mt-0.5 flex flex-col gap-0.5 border-l border-border pl-3">
              {item.sub.map((s) => (
                <Link
                  key={s.url}
                  to={s.url}
                  onClick={onNavigate}
                  tabIndex={active ? undefined : -1}
                  aria-current={onPath(pathname, s.url) ? "page" : undefined}
                  className={cn(
                    "flex min-h-[30px] items-center rounded-lg px-2.5 text-[13px]",
                    onPath(pathname, s.url) ? "font-semibold text-ink" : "text-muted-foreground hover:bg-[#F1EFEB] hover:text-ink",
                  )}
                >
                  {s.title}
                </Link>
              ))}
            </div>
          </Slide>
        )}
      </div>
    );
  };

  return (
    <nav aria-label="Admin" className="flex flex-col gap-0.5">
      {NAV.map((group, gi) => {
        if (!group.label) return <div key={gi} className="flex flex-col gap-0.5">{group.items.map(renderItem)}</div>;
        const isOpen = open === gi;
        const holdsActive = gi === activeGroup;
        const GroupIcon = group.icon ?? group.items[0].icon;
        const verifyHere = group.items.some((i) => i.badge === "verify") && !!toVerify;
        return (
          <div key={gi} className={cn("mt-1 rounded-xl transition-colors", isOpen && "bg-[#F7F6F3]")}>
            <button
              type="button"
              onClick={() => setOpen(isOpen ? -1 : gi)}
              aria-expanded={isOpen}
              className={cn(
                "flex min-h-[40px] w-full items-center gap-3 rounded-xl px-3 text-left text-[13px] font-bold uppercase tracking-[0.8px] transition-colors",
                isOpen || holdsActive ? "text-ink" : "text-muted-foreground hover:bg-[#F1EFEB] hover:text-ink",
              )}
            >
              <GroupIcon className="h-4 w-4 shrink-0 opacity-70" />
              <span className="flex-1 truncate">{group.label}</span>
              {!isOpen && holdsActive && <span aria-hidden="true" className="h-1.5 w-1.5 rotate-45 bg-brand-red" />}
              {!isOpen && verifyHere && (
                <span className="rounded-md bg-[#FFF3DF] px-1.5 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-[#8A5300]">{toVerify}</span>
              )}
              <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform duration-300", isOpen && "rotate-180")} />
            </button>
            <Slide open={isOpen}>
              <div className="flex flex-col gap-0.5 px-1 pb-1.5">{group.items.map(renderItem)}</div>
            </Slide>
          </div>
        );
      })}
    </nav>
  );
}

// Height animation with CSS grid rows, so sections slide open and shut smoothly.
function Slide({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none",
        open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
      )}
      inert={open ? undefined : ""}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}

function Logo() {
  return (
    <Link to="/admin/dashboard" translate="no" className="notranslate flex h-11 items-center px-3 font-display text-[22px] font-bold text-ink">
      jobs<span className="text-brand-red">.al</span>
      <span className="ml-2 rounded-md bg-[#F1EFEB] px-2 py-0.5 font-sans text-xs font-semibold text-ink-soft">Admin</span>
    </Link>
  );
}

export default function AdminLayout() {
  const { user, userRole, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  // Wait for both auth session AND role lookup before deciding.
  const roleResolving = !!user && userRole === null;

  useEffect(() => {
    if (loading || roleResolving) return;
    if (!user) {
      navigate("/auth");
      return;
    }
    if (userRole !== "admin") {
      navigate("/");
      toast.error("Access denied");
    }
  }, [loading, roleResolving, user, userRole, navigate]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (loading || roleResolving) return null;
  if (!user || userRole !== "admin") return null;

  const initial = (user.email || "A").charAt(0).toUpperCase();

  return (
    <AdminLanguageProvider>
      <div className="flex min-h-screen w-full bg-paper font-sans text-ink">
        <aside className="sticky top-0 hidden h-screen w-[250px] shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-border bg-white px-3 py-[18px] [scrollbar-width:none] lg:flex [&::-webkit-scrollbar]:hidden">
          <Logo />
          <div className="mt-2"><SidebarNav /></div>
        </aside>

        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetContent side="left" className="w-[270px] overflow-y-auto bg-white p-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <SheetTitle className="sr-only">Admin menu</SheetTitle>
            <Logo />
            <div className="mt-2"><SidebarNav onNavigate={() => setMenuOpen(false)} /></div>
          </SheetContent>
        </Sheet>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-paper/90 px-4 backdrop-blur sm:px-8">
            <button type="button" onClick={() => setMenuOpen(true)} aria-label="Open menu" className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-border bg-white lg:hidden">
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-10 max-w-[480px] flex-1 items-center gap-2.5 rounded-[10px] border border-border bg-white px-3 text-left text-sm text-muted-foreground hover:border-[#CFCBC4]"
            >
              <Search className="h-4 w-4 shrink-0" />
              <span className="truncate">Search users, companies, jobs, invoices</span>
              <span className="ml-auto hidden rounded-md bg-[#F1EFEB] px-2 py-0.5 text-xs font-semibold text-ink-soft sm:inline">Ctrl K</span>
            </button>
            <span className="flex-1" />
            <a href="/" target="_blank" rel="noreferrer" className="hidden items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-ink sm:flex">
              View site <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <DropdownMenu>
              <DropdownMenuTrigger aria-label="Account" className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-sm font-bold text-white">
                {initial}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <div className="text-sm font-semibold">{user.email?.split("@")[0]}</div>
                  <div className="truncate text-xs text-muted-foreground">{user.email}</div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={async () => { await signOut(); navigate("/"); }} className="text-brand-red">
                  <LogOut className="mr-2 h-4 w-4" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </header>

          <main className="min-w-0 flex-1">
            <ErrorBoundary key={location.pathname}>
              <Outlet />
            </ErrorBoundary>
          </main>
        </div>
      </div>
      <AdminSearch open={searchOpen} onOpenChange={setSearchOpen} />
    </AdminLanguageProvider>
  );
}
