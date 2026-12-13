import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { BANNER_PLACEMENTS } from "@/lib/banners";
import { AdminPage, PageHeader, Card, Tabs, Tag } from "@/components/admin/ui";
import AdminBanners from "./AdminBanners";
import AdminAds from "./AdminAds";
import AdminPromoCodes from "./AdminPromoCodes";
import AdminAdAnalytics from "./AdminAdAnalytics";

type Tab = "banners" | "products" | "campaigns" | "promo" | "performance";
const TABS: { key: Tab; label: string }[] = [
  { key: "banners", label: "Banners" }, { key: "products", label: "Ad products" }, { key: "campaigns", label: "Campaigns" },
  { key: "promo", label: "Promo codes" }, { key: "performance", label: "Performance" },
];

/** Ads & banners in one place: the old Banners, Ads, Ad analytics and Promo codes pages as tabs. */
export default function AdminAdsHub({ initial = "banners" }: { initial?: Tab }) {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find((t) => t.key === params.get("tab"))?.key ?? initial) as Tab;
  const { data: banners = [] } = useQuery({
    queryKey: ["admin-banner-spaces"],
    queryFn: async () => (await supabase.from("site_banners").select("id, name, placement, is_active, starts_at, ends_at, priority")).data ?? [],
  });
  const now = Date.now();
  const live = (b: any) => b.is_active && (!b.starts_at || Date.parse(b.starts_at) <= now) && (!b.ends_at || Date.parse(b.ends_at) > now);
  const empty = BANNER_PLACEMENTS.filter((p) => !banners.some((b: any) => b.placement === p.value && live(b))).length;

  return (
    <AdminPage>
      <PageHeader title="Ads & banners" sub="Banner spaces on the site and the promotions employers can buy." />
      {tab === "banners" && (
        <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-2 lg:grid-cols-4">
          {BANNER_PLACEMENTS.map((p) => {
            const showing = banners.filter((b: any) => b.placement === p.value && live(b)).sort((a: any, b: any) => (b.priority || 0) - (a.priority || 0));
            return (
              <div key={p.value} className="flex flex-col gap-3 rounded-[18px] border border-border bg-white p-4">
                <div className="grid h-[84px] place-items-center rounded-xl border-[1.5px] border-dashed border-[#D8D5CF] bg-[repeating-linear-gradient(135deg,#FBFAF8_0_10px,#F4F2EE_10px_20px)] px-3 text-center text-[13px] text-[#8F939B]">
                  {showing[0] ? <strong className="text-ink">{showing[0].name}</strong> : p.size.split(" (")[0]}
                </div>
                <div>
                  <strong className="block text-sm text-ink">{p.label}</strong>
                  <span className="text-[13px] text-muted-foreground">{p.where}</span>
                </div>
                {showing.length ? <Tag tone="green">{showing.length === 1 ? "1 banner live" : `${showing.length} banners taking turns`}</Tag> : <Tag tone="amber">Nothing showing</Tag>}
              </div>
            );
          })}
        </div>
      )}
      {tab === "banners" && empty === BANNER_PLACEMENTS.length && <p className="-mt-2 text-[13px] text-muted-foreground">All {empty} banner spaces are empty right now.</p>}
      <Card className="overflow-visible">
        <Tabs<Tab> value={tab} onChange={(t) => setParams(t === "banners" ? {} : { tab: t })} tabs={TABS} />
        <div className="p-4 sm:p-5">
          {tab === "banners" && <AdminBanners embedded />}
          {tab === "products" && <AdminAds section="products" />}
          {tab === "campaigns" && <AdminAds section="campaigns" />}
          {tab === "promo" && <AdminPromoCodes embedded />}
          {tab === "performance" && <AdminAdAnalytics />}
        </div>
      </Card>
    </AdminPage>
  );
}
