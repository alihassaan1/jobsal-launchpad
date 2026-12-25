import { ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Menu, LogOut } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Link, useNavigate, stripLang } from "@/lib/router";
import TiranaSkyline from "@/components/brand/TiranaSkyline";
import { cn } from "@/lib/utils";

export interface DashboardNavItem {
  to: string;
  label: string;
  icon: ReactNode;
  badge?: string | number;
  exact?: boolean;
}

export interface DashboardNavSection {
  label?: string;
  items: DashboardNavItem[];
}

/**
 * Shared chrome for the employer and candidate dashboard areas: a left sidebar
 * on desktop (≥769px) that collapses into a horizontal sheet menu on mobile,
 * matching the admin panel's own left-sidebar layout. `brandCard` is the small
 * identity card shown under the logo (company name + package, or the
 * candidate's name + profile strength).
 */
export default function DashboardShell({
  sections,
  brandCard,
  children,
}: {
  sections: DashboardNavSection[];
  brandCard?: ReactNode;
  children: ReactNode;
}) {
  const location = useLocation();
  const path = stripLang(location.pathname);
  const { signOut } = useAuth();
  const navigate = useNavigate();

  const isActive = (item: DashboardNavItem) =>
    item.exact ? path === item.to : path === item.to || path.startsWith(item.to + "/");

  const NavLinks = ({ onNavigate }: { onNavigate?: () => void }) => (
    <>
      {sections.map((section, si) => (
        <div key={si} className="flex flex-col gap-0.5">
          {section.label && (
            <div className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{section.label}</div>
          )}
          {section.items.map((item) => {
            const active = isActive(item);
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={onNavigate}
                className={cn(
                  "flex h-11 shrink-0 items-center gap-2.5 rounded-xl px-3 text-sm font-medium transition-colors",
                  active ? "bg-ink text-white" : "text-ink hover:bg-muted",
                )}
              >
                <span className="shrink-0 [&>svg]:h-[18px] [&>svg]:w-[18px]">{item.icon}</span>
                <span className="truncate">{item.label}</span>
                {item.badge !== undefined && (
                  <span className={cn("ml-auto rounded-full px-2 py-0.5 text-xs font-semibold", active ? "bg-white/20 text-white" : "bg-brand-red text-white")}>
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      ))}
    </>
  );

  return (
    <div className="flex min-h-screen w-full bg-background">
      {/* Desktop sidebar */}
      <aside className="hidden w-[260px] shrink-0 flex-col gap-1 border-r border-border bg-white p-3.5 min-[769px]:flex">
        <Link to="/" translate="no" className="notranslate mb-2 flex h-12 items-center px-2 font-display text-2xl font-bold text-ink">
          jobs<span className="text-brand-red">.al</span>
        </Link>
        {brandCard && <div className="mb-3">{brandCard}</div>}
        <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto">
          <NavLinks />
        </nav>
        <Button variant="ghost" className="justify-start gap-2 text-muted-foreground hover:text-brand-red" onClick={() => { signOut(); navigate("/"); }}>
          <LogOut className="h-4 w-4" /> Sign out
        </Button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="flex h-14 items-center justify-between border-b border-border bg-white px-4 min-[769px]:hidden">
          <Link to="/" translate="no" className="notranslate font-display text-xl font-bold text-ink">
            jobs<span className="text-brand-red">.al</span>
          </Link>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" aria-label="Open menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="flex w-[82vw] max-w-sm flex-col gap-1 p-3.5">
              {brandCard && <div className="mb-2 mt-2">{brandCard}</div>}
              <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto">
                <NavLinks />
              </nav>
              <Button variant="ghost" className="justify-start gap-2 text-muted-foreground hover:text-brand-red" onClick={() => { signOut(); navigate("/"); }}>
                <LogOut className="h-4 w-4" /> Sign out
              </Button>
            </SheetContent>
          </Sheet>
        </header>

        <main className="flex-1 bg-paper/60">{children}</main>

        <footer className="relative h-[72px] shrink-0 overflow-hidden border-t border-border bg-ink">
          <TiranaSkyline height={72} seed={11} />
        </footer>
      </div>
    </div>
  );
}
