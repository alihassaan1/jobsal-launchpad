import { useState, useEffect, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { Link } from "@/lib/router";
import { supabase } from "@/integrations/supabase/client";
import { Search, Eye, Loader2 } from "lucide-react";
import { Helmet } from "react-helmet";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import { useLanguage } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";

const POSTS_PER_PAGE = 13; // 1 lead + 12 in the grid

const formatCategory = (cat: string) =>
  (cat || "").replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

const PLACEHOLDERS = ["#FCEDEE", "#EAF1FB", "#FFF3DF", "#E9F6EE", "#F3ECFA", "#E6F4F7"];

const Media = ({ post, index, className }: { post: any; index: number; className?: string }) => (
  <span aria-hidden="true" className={cn("relative block overflow-hidden rounded-2xl", className)} style={{ background: PLACEHOLDERS[index % PLACEHOLDERS.length] }}>
    {post.featured_image ? (
      <img src={post.featured_image} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
    ) : (
      <>
        <span className="absolute -right-6 -top-6 h-24 w-24 rotate-45 rounded-xl bg-white/50" />
        <span className="absolute bottom-4 left-4 h-10 w-10 rotate-45 rounded-md bg-brand-red/20" />
      </>
    )}
  </span>
);

const Blog = () => {
  const { language, L } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const [posts, setPosts] = useState<any[]>([]);
  const [popularPosts, setPopularPosts] = useState<any[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [searchQuery, setSearchQuery] = useState(searchParams.get("search") || "");
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get("category") || "all");
  // Article language: posts store "en" or "al"; "all" shows both.
  const [postLang, setPostLang] = useState(searchParams.get("lang") || "all");

  const formatDate = (d: string | null) =>
    d ? new Date(d).toLocaleDateString(language === "sq" ? "sq-AL" : "en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";

  const buildQuery = useCallback(
    (from: number, count: number) => {
      let query = supabase
        .from("posts_public")
        .select("*, profiles!posts_author_id_fkey(full_name)")
        .eq("is_published", true)
        .order("published_at", { ascending: false })
        .range(from, from + count - 1);
      if (searchQuery) query = query.or(`title.ilike.%${searchQuery}%,content.ilike.%${searchQuery}%`);
      if (selectedCategory !== "all") query = query.eq("category", selectedCategory);
      if (postLang !== "all") query = query.eq("language", postLang);
      return query;
    },
    [searchQuery, selectedCategory, postLang]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const { data, error } = await buildQuery(0, POSTS_PER_PAGE);
      if (cancelled) return;
      if (error) console.error("Error fetching posts:", error);
      setPosts(data || []);
      setHasMore((data?.length || 0) === POSTS_PER_PAGE);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [buildQuery]);

  useEffect(() => {
    (async () => {
      const [popular, cats] = await Promise.all([
        supabase.from("posts_public").select("id, title, slug, views_count, featured_image").eq("is_published", true).order("views_count", { ascending: false }).limit(4),
        supabase.from("posts_public").select("category").eq("is_published", true),
      ]);
      if (popular.data) setPopularPosts(popular.data);
      if (cats.data) setCategories([...new Set(cats.data.map((p: any) => p.category))].filter(Boolean) as string[]);
    })();
  }, []);

  const loadMore = async () => {
    setLoadingMore(true);
    const { data, error } = await buildQuery(posts.length, 12);
    if (error) console.error("Error loading more posts:", error);
    if (data) {
      setPosts((prev) => [...prev, ...data]);
      setHasMore(data.length === 12);
    }
    setLoadingMore(false);
  };

  const updateParams = (params: Record<string, string>) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(params).forEach(([k, v]) => (v && v !== "all" ? next.set(k, v) : next.delete(k)));
    setSearchParams(next);
  };

  const handleSearch = (v: string) => { setSearchQuery(v); updateParams({ search: v }); };
  const handleCategory = (v: string) => { setSelectedCategory(v); updateParams({ category: v }); };
  const handleLang = (v: string) => { const n = postLang === v ? "all" : v; setPostLang(n); updateParams({ lang: n }); };

  const [lead, ...rest] = posts;

  return (
    <>
      <Helmet>
        <title>Albania Jobs Blog | Career Advice & Job Market Insights</title>
        <meta name="description" content="Expert career advice, resume tips & Albanian job market trends. Discover salary guides, interview tips, career opportunities & employment insights for professionals and expats in Albania." />
        <meta name="keywords" content="career advice albania, job market albania, resume tips, interview tips, salary guide albania, employment trends, career blog" />
        <meta property="og:title" content="Albania Jobs Blog | Career Advice & Job Market Insights" />
        <meta property="og:description" content="Expert career advice, resume tips & Albanian job market trends for professionals and expats." />
        <meta property="og:url" content="https://jobs.al/blog" />
        <meta property="og:image" content="https://jobs.al/og-image.jpg" />
        <link rel="canonical" href="https://jobs.al/blog" />
      </Helmet>

      <div className="flex min-h-screen flex-col bg-background">
        <Navigation />

        <section className="border-b border-border">
          <div className="mx-auto flex max-w-[1240px] flex-col gap-7 px-4 pb-6 pt-14 min-[640px]:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div className="flex max-w-[720px] flex-col gap-3">
                <h1 className="m-0 font-display text-4xl leading-[1.04] tracking-[-1.6px] sm:text-[56px]">{L("Këshilla karriere për Shqipërinë", "Career advice for Albania")}</h1>
                <p className="m-0 text-lg text-ink-soft">{L("Paga, tendenca punësimi dhe udhëzues praktikë për punëkërkuesit dhe punëdhënësit.", "Salaries, hiring trends and practical guides for job seekers and employers.")}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex h-11 w-full items-center gap-2 rounded-[10px] border border-border px-3 sm:w-64">
                  <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="sr-only">{L("Kërko artikuj", "Search articles")}</span>
                  <input value={searchQuery} onChange={(e) => handleSearch(e.target.value)} placeholder={L("Kërko artikuj...", "Search articles...")} className="w-full border-0 bg-transparent text-[15px] outline-none" />
                </label>
                <div role="group" aria-label={L("Gjuha e artikujve", "Article language")} className="inline-flex rounded-[10px] border border-border p-0.5">
                  {[{ v: "en", label: "English" }, { v: "al", label: "Shqip" }].map((o) => (
                    <button key={o.v} type="button" aria-pressed={postLang === o.v} onClick={() => handleLang(o.v)} className={cn("h-9 rounded-lg px-3.5 text-sm font-semibold", postLang === o.v ? "bg-ink text-white" : "text-ink-soft")}>
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <nav aria-label={L("Kategoritë", "Categories")} className="flex gap-6 overflow-x-auto [scrollbar-width:none]">
              {["all", ...categories].map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button key={cat} type="button" aria-current={active ? "true" : undefined} onClick={() => handleCategory(cat)} className={cn("whitespace-nowrap border-b-2 pb-3 text-[15px] font-semibold", active ? "border-brand-red text-ink" : "border-transparent text-ink-soft hover:text-ink")}>
                    {cat === "all" ? L("Të gjitha", "All") : formatCategory(cat)}
                  </button>
                );
              })}
            </nav>
          </div>
        </section>

        <div className="mx-auto w-full max-w-[1240px] px-4 py-10 min-[640px]:px-6 lg:px-8">
          {loading ? (
            <div className="space-y-6">
              <div className="h-[320px] animate-pulse rounded-3xl bg-muted" />
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {[...Array(6)].map((_, i) => <div key={i} className="aspect-[3/2] animate-pulse rounded-2xl bg-muted" />)}
              </div>
            </div>
          ) : posts.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-border py-16 text-center text-ink-soft">{L("Nuk u gjetën artikuj. Provoni filtra të tjerë.", "No articles found. Try adjusting your filters.")}</div>
          ) : (
            <>
              <Link to={`/blog/${lead.slug}`} className="reveal group flex flex-wrap items-stretch gap-8 rounded-3xl border border-border bg-paper p-4 text-ink sm:p-5">
                <Media post={lead} index={0} className="min-h-[240px] flex-[1_1_420px]" />
                <span className="flex flex-[1_1_360px] flex-col justify-center gap-3 p-2 sm:p-4">
                  <span className="text-sm text-muted-foreground">
                    <span className="mr-1 rounded-md bg-brand-red px-2 py-0.5 text-xs font-bold text-white">{L("Më i riu", "Latest")}</span>
                    {formatCategory(lead.category)} · {formatDate(lead.published_at)}
                  </span>
                  <strong className="font-display text-3xl leading-tight tracking-[-0.8px] group-hover:text-brand-red">{lead.title}</strong>
                  {lead.excerpt && <span className="line-clamp-3 text-[17px] leading-relaxed text-ink-soft">{lead.excerpt}</span>}
                  <span className="font-semibold text-brand-red">{L("Lexo artikullin →", "Read the article →")}</span>
                </span>
              </Link>

              {rest.length > 0 && (
                <div className="mt-10 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
                  {rest.map((post, i) => (
                    <Link key={post.id} to={`/blog/${post.slug}`} className="reveal group flex flex-col gap-3 text-ink">
                      <Media post={post} index={i + 1} className="aspect-[3/2] w-full" />
                      <span className="text-sm text-muted-foreground">{formatCategory(post.category)} · {formatDate(post.published_at)}</span>
                      <strong className="text-lg leading-snug group-hover:text-brand-red">{post.title}</strong>
                    </Link>
                  ))}
                </div>
              )}

              {hasMore && (
                <div className="mt-12 flex justify-center">
                  <button type="button" onClick={loadMore} disabled={loadingMore} className="flex h-[52px] items-center gap-2 rounded-xl border border-ink px-7 font-semibold text-ink disabled:opacity-60">
                    {loadingMore && <Loader2 className="h-4 w-4 animate-spin" />}
                    {L("Më shumë artikuj", "Load more articles")}
                  </button>
                </div>
              )}
            </>
          )}

          {popularPosts.length > 0 && (
            <section className="reveal mt-16 border-t border-border pt-10">
              <h2 className="m-0 mb-5 font-display text-2xl tracking-[-0.5px]">{L("Më të lexuarat", "Most read")}</h2>
              <ol className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-4">
                {popularPosts.map((post, i) => (
                  <li key={post.id}>
                    <Link to={`/blog/${post.slug}`} className="group flex gap-3 text-ink">
                      <span className="font-display text-3xl font-bold leading-none text-brand-red/40">{i + 1}</span>
                      <span className="flex min-w-0 flex-col gap-1">
                        <span className="line-clamp-2 font-semibold leading-snug group-hover:text-brand-red">{post.title}</span>
                        <span className="flex items-center gap-1 text-xs text-muted-foreground"><Eye className="h-3 w-3" />{post.views_count} {L("lexime", "views")}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>

        <section className="mx-auto w-full max-w-[1240px] px-4 pb-16 min-[640px]:px-6 lg:px-8">
          <div className="reveal flex flex-wrap items-center justify-between gap-8 rounded-[28px] bg-ink p-8 text-white sm:px-14 sm:py-12">
            <div className="flex max-w-[620px] flex-col gap-2">
              <h2 className="m-0 font-display text-3xl tracking-[-1px]">{L("Lexuat mjaft? Gjeni punën.", "Read enough? Find the job.")}</h2>
              <p className="m-0 text-[17px] text-[#C9CBD0]">{L("Kërkoni punë të hapura, ose krijoni fillimisht CV-në në pesë minuta.", "Search open jobs, or build your CV first in five minutes.")}</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to="/jobs" className="flex h-14 items-center rounded-xl bg-brand-red px-7 font-semibold text-white hover:bg-brand-dark">{L("Shfleto punët", "Browse jobs")}</Link>
              <Link to="/resume-builder" className="flex h-14 items-center rounded-xl border border-[#3A3D45] px-7 font-semibold text-white">{L("Krijo CV-në", "Build my CV")}</Link>
            </div>
          </div>
        </section>

        <Footer />
      </div>
    </>
  );
};

export default Blog;
