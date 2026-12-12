import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { LayoutDashboard, Briefcase, Users, Search, Building2, BarChart3, CreditCard } from "lucide-react";
import type { DashboardNavSection } from "./DashboardShell";

export const employerNavSections: DashboardNavSection[] = [
  {
    items: [
      { to: "/dashboard", label: "Overview", icon: <LayoutDashboard />, exact: true },
      { to: "/dashboard", label: "Jobs", icon: <Briefcase />, exact: true },
      { to: "/dashboard", label: "Applicants", icon: <Users />, exact: true },
      { to: "/employer/talent", label: "Talent pool", icon: <Search /> },
      { to: "/dashboard/company", label: "Company page", icon: <Building2 /> },
      { to: "/employer/analytics", label: "Analytics", icon: <BarChart3 /> },
      { to: "/employer/billing", label: "Package & billing", icon: <CreditCard /> },
    ],
  },
];

/** Resolves the current user's company the same way EmployerDashboard does: owner first, then team membership. */
async function fetchEmployerCompany(userId: string) {
  const { data: owned } = await supabase.from("companies").select("id, name").eq("owner_id", userId).maybeSingle();
  if (owned) return owned;
  const { data: membership } = await supabase
    .from("company_members")
    .select("company_id")
    .eq("user_id", userId)
    .in("role", ["owner", "recruiter"])
    .limit(1)
    .maybeSingle();
  if (!membership) return null;
  const { data: memberCompany } = await supabase.from("companies").select("id, name").eq("id", membership.company_id).maybeSingle();
  return memberCompany;
}

/** The company-name + package-tier card shown under the logo in the employer sidebar. */
export function EmployerBrandCard() {
  const { user } = useAuth();
  const { data: company } = useQuery({
    queryKey: ["employerBrandCard", user?.id],
    enabled: !!user?.id,
    queryFn: () => fetchEmployerCompany(user!.id),
  });
  const { data: pkg } = useQuery({
    queryKey: ["employerBrandPackage", company?.id],
    enabled: !!company?.id,
    queryFn: async () => {
      const { data } = await supabase
        .from("client_package_offers")
        .select("package_name, status")
        .eq("company_id", company!.id)
        .eq("status", "paid")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return data;
    },
  });
  const name = company?.name || "Your Company";
  const initials = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-border p-2.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#FFF3DF] text-[13px] font-bold text-[#8A5300]">
        {initials || "C"}
      </span>
      <span className="flex min-w-0 flex-col">
        <strong className="truncate text-sm">{name}</strong>
        <span className="truncate text-xs text-muted-foreground">{pkg?.package_name || "No active package"}</span>
      </span>
    </div>
  );
}
