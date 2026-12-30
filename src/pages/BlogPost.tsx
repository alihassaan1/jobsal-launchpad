import BannerSlot from "@/components/BannerSlot";
import { sanitizeRichHtml } from "@/lib/sanitizeHtml";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Link, useNavigate } from "@/lib/router";
import { supabase } from "@/integrations/supabase/client";
import { Share2, Facebook, Linkedin } from "lucide-react";
import { Helmet } from "react-helmet";
import { toast } from "sonner";
import Navigation from "@/components/Navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import { useSocialLinks } from "@/hooks/useSocialLinks";

const formatCategory = (cat: string) => (cat || "").replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

const BlogPost = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { language, L } = useLanguage();
  const { social_facebook: fbUrl } = useSocialLinks();
  const [post, setPost] = useState<any>(null);
  const [canonicalSlug, setCanonicalSlug] = useState<string | null>(null);
  const [author, setAuthor] = useState<any>(null);
  const [relatedPosts, setRelatedPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (slug) {
      fetchPost();
      incrementViews();
    }
  }, [slug]);

  const fetchPost = async () => {
    const { data, error } = await supabase
      .from('posts_public')
      .select('*, profiles!posts_author_id_fkey(full_name, avatar_url), blog_authors(name, bio, location)')
      .eq('slug', slug)
      .eq('is_published', true)
      .single();

    if (error) {
      console.error('Error fetching post:', error);
      toast.error("Post not found");
      navigate('/blog');
      return;
    }

    if (data) {
      // Clean content from markdown code block artifacts
      const cleanedContent = data.content
        .replace(/```html\s*/gi, '')
        .replace(/```\s*/gi, '');
      
      setPost({ ...data, content: cleanedContent });
      const { data: first } = await supabase
        .from('posts_public')
        .select('slug')
        .eq('title', data.title)
        .eq('is_published', true)
        .order('published_at', { ascending: true })
        .limit(1);
      setCanonicalSlug(first?.[0]?.slug || data.slug);
      
      // Use blog_author if present, otherwise fall back to profile or default
      if (data.blog_authors) {
        setAuthor({ full_name: data.blog_authors.name, avatar_url: null, bio: data.blog_authors.bio });
      } else if (data.profiles) {
        setAuthor(data.profiles);
      } else {
        setAuthor({ full_name: 'Andi Krasniqi', avatar_url: null });
      }
      
      fetchRelatedPosts(data.category, data.id);
    }
    setLoading(false);
  };

  const incrementViews = async () => {
    await supabase.rpc('increment_post_views', { post_slug: slug });
  };

  const fetchRelatedPosts = async (category: string, currentId: string) => {
    const { data } = await supabase
      .from('posts_public')
      .select('id, title, slug, excerpt, featured_image, category, published_at')
      .eq('category', category)
      .eq('is_published', true)
      .neq('id', currentId)
      .limit(3);

    if (data) setRelatedPosts(data);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString(language === 'sq' ? 'sq-AL' : 'en-GB', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const getRelatedPostFallback = (relatedPost: any) => {
    const searchableText = `${relatedPost.slug || ''} ${relatedPost.title || ''}`.toLowerCase();

    if (searchableText.includes('freelanc')) return '/blog/freelancing-guide-albania.jpg';
    if (searchableText.includes('remote') || searchableText.includes('hybrid')) return '/blog/hybrid-work-albania.jpg';
    if (searchableText.includes('salary')) return '/blog/salary-guide-albania-2026.jpg';
    if (searchableText.includes('interview')) return '/blog/interview-mistakes-2026.jpg';
    if (searchableText.includes('graduate')) return '/blog/graduate-jobs-albania.jpg';
    if (searchableText.includes('tech') || searchableText.includes('digital')) return '/blog/albania-tech-boom-2026.jpg';
    return '/blog/personal-branding-albania.jpg';
  };

  const getRelatedPostImage = (relatedPost: any) => {
    const image = relatedPost.featured_image?.trim();
    const isGenericImage = !image || image.endsWith('/og-image.jpg') || image === '/og-image.jpg';
    return isGenericImage ? getRelatedPostFallback(relatedPost) : image;
  };

  const siteOrigin = 'https://jobs.al';
  const shareUrl = `${siteOrigin}/blog/${slug}`;
  const shareTitle = post?.title || '';
  
  // Estimate reading time
  const getReadingTime = (content: string) => {
    const text = content.replace(/<[^>]+>/g, '');
    const words = text.split(/\s+/).length;
    return Math.max(1, Math.ceil(words / 200));
  };
  const readingTime = post ? getReadingTime(post.content) : 0;

  const handleShare = (platform: string) => {
    const urls: Record<string, string> = {
      facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`,
      linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`,
      whatsapp: `https://wa.me/?text=${encodeURIComponent(shareTitle + ' ' + shareUrl)}`
    };

    if (urls[platform]) {
      window.open(urls[platform], '_blank', 'width=600,height=400');
    }
  };

  const copyLink = () => {
    navigator.clipboard.writeText(shareUrl);
    toast.success("Link copied to clipboard!");
  };

  if (loading) {
    return (
      <>
        <Navigation />
        <div className="min-h-screen bg-background">
          <div className="container mx-auto px-4 py-12">
            <div className="max-w-4xl mx-auto animate-pulse">
              <div className="h-8 bg-muted rounded w-3/4 mb-4"></div>
              <div className="h-64 bg-muted rounded mb-8"></div>
              <div className="space-y-3">
                {[...Array(10)].map((_, i) => (
                  <div key={i} className="h-4 bg-muted rounded"></div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </>
    );
  }

  if (!post) return null;

  return (
    <>
      <Navigation />
      <Helmet>
        <html lang={post.language} />
        <title>{post.meta_title || post.title} | Jobs.al Blog</title>
        <meta name="description" content={post.meta_description || post.excerpt} />
        <meta name="keywords" content={post.meta_keywords?.join(', ') || post.tags?.join(', ')} />
        <meta name="author" content={author?.full_name || 'Jobs.al'} />
        <meta property="og:title" content={post.meta_title || post.title} />
        <meta property="og:description" content={post.meta_description || post.excerpt} />
        <meta property="og:type" content="article" />
        <meta property="og:url" content={shareUrl} />
        <meta property="og:image" content={post.featured_image && post.featured_image.startsWith('http') ? post.featured_image : `${siteOrigin}/og-image.jpg`} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:site_name" content="Jobs.al" />
        <meta property="og:locale" content={post.language === 'en' ? 'en_US' : 'sq_AL'} />
        <meta property="article:published_time" content={post.published_at} />
        <meta property="article:modified_time" content={post.updated_at} />
        <meta property="article:author" content={author?.full_name} />
        <meta property="article:section" content={post.category} />
        {post.tags?.map((tag: string) => (
          <meta key={tag} property="article:tag" content={tag} />
        ))}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:site" content="@jobs_al" />
        <meta name="twitter:title" content={post.meta_title || post.title} />
        <meta name="twitter:description" content={post.meta_description || post.excerpt} />
        <meta name="twitter:image" content={post.featured_image && post.featured_image.startsWith('http') ? post.featured_image : `${siteOrigin}/og-image.jpg`} />
        <link rel="canonical" href={`https://jobs.al/blog/${canonicalSlug || slug}`} />
        
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Article",
            "headline": post.meta_title || post.title,
            "description": post.meta_description || post.excerpt,
            "image": post.featured_image?.startsWith('http') ? post.featured_image : `${siteOrigin}/og-image.jpg`,
            "datePublished": post.published_at,
            "dateModified": post.updated_at,
            "wordCount": post.content.replace(/<[^>]+>/g, '').split(/\s+/).length,
            "author": {
              "@type": "Person",
              "name": author?.full_name || "Andi Krasniqi"
            },
            "publisher": {
              "@type": "Organization",
              "name": "Jobs.al",
              "url": "https://jobs.al",
              "logo": {
                "@type": "ImageObject",
                "url": `${siteOrigin}/favicon.png`
              }
            },
            "mainEntityOfPage": {
              "@type": "WebPage",
              "@id": shareUrl
            },
            "keywords": post.meta_keywords?.join(', ') || post.tags?.join(', '),
            "inLanguage": post.language === 'en' ? 'en-US' : 'sq-AL',
            "articleSection": post.category?.replace(/[-_]/g, ' ')
          })}
        </script>
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://jobs.al" },
              { "@type": "ListItem", "position": 2, "name": "Blog", "item": "https://jobs.al/blog" },
              { "@type": "ListItem", "position": 3, "name": post.title, "item": shareUrl }
            ]
          })}
        </script>
      </Helmet>

      <div className="flex min-h-screen flex-col bg-background">
        <article className="mx-auto w-full max-w-[1240px] px-4 pt-8 min-[640px]:px-6 lg:px-8">
          <nav aria-label="Breadcrumb" className="mb-6 flex gap-2 text-sm text-muted-foreground">
            <Link to="/blog" className="text-ink-soft hover:text-brand-red">Blog</Link>
            <span aria-hidden="true">/</span>
            <Link to={`/blog?category=${encodeURIComponent(post.category)}`} className="text-ink-soft hover:text-brand-red">{formatCategory(post.category)}</Link>
          </nav>
          <header className="flex max-w-[860px] flex-col gap-5">
            <h1 className="m-0 font-display text-4xl leading-[1.06] tracking-[-1.4px] sm:text-5xl">{post.title}</h1>
            {post.excerpt && <p className="m-0 text-xl leading-relaxed text-ink-soft">{post.excerpt}</p>}
            <div className="flex flex-wrap items-center gap-3">
              <span aria-hidden="true" className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-red font-bold text-white">
                {author?.full_name?.charAt(0) || "J"}
              </span>
              <span className="text-[15px] text-ink-soft">
                <strong className="text-ink">{author?.full_name || "Jobs.al"}</strong>
                {" · "}{formatDate(post.published_at)}{" · "}{readingTime} {L("min lexim", "min read")}
                {" · "}{post.language === "en" ? "English" : "Shqip"}
              </span>
              <span className="flex-1" />
              <div className="flex items-center gap-2">
                <button type="button" aria-label="Facebook" data-fb-placement="blog_share" data-fb-kind="share" onClick={() => handleShare("facebook")} className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-border"><Facebook className="h-4 w-4" /></button>
                <button type="button" aria-label="LinkedIn" onClick={() => handleShare("linkedin")} className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-border"><Linkedin className="h-4 w-4" /></button>
                <button type="button" aria-label="WhatsApp" onClick={() => handleShare("whatsapp")} className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-border"><Share2 className="h-4 w-4" /></button>
                <button type="button" onClick={copyLink} className="flex h-10 items-center rounded-[10px] border border-border px-3.5 text-sm font-semibold">{L("Kopjo lidhjen", "Copy link")}</button>
              </div>
            </div>
          </header>
          {post.featured_image && (
            <div className="mt-8 overflow-hidden rounded-3xl bg-muted">
              <img
                src={post.featured_image}
                alt={post.title}
                className="h-[260px] w-full object-cover sm:h-[440px]"
                onError={(e) => { e.currentTarget.parentElement!.style.display = "none"; }}
              />
            </div>
          )}
        </article>

        <div className="mx-auto flex w-full max-w-[1240px] flex-wrap items-start gap-14 px-4 py-12 min-[640px]:px-6 lg:px-8">
          <div className="min-w-0 flex-[999_1_620px]">
            <div className="prose prose-lg max-w-[720px] text-[#33373F]
              [&_h2]:font-display [&_h2]:text-[28px] [&_h2]:font-bold [&_h2]:tracking-[-0.6px] [&_h2]:text-ink [&_h2]:mt-10 [&_h2]:mb-4
              [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-ink [&_h3]:mt-7 [&_h3]:mb-3
              [&_p]:mb-5 [&_p]:leading-[1.75]
              [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-5 [&_ul]:space-y-2
              [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-5 [&_ol]:space-y-2
              [&_table]:w-full [&_table]:border-collapse [&_table]:my-6
              [&_th]:border [&_th]:border-border [&_th]:bg-paper [&_th]:p-3 [&_th]:text-left [&_th]:font-semibold
              [&_td]:border [&_td]:border-border [&_td]:p-3
              [&_strong]:font-semibold [&_strong]:text-ink
              [&_em]:italic
              [&_a]:text-brand-red [&_a]:underline [&_a]:hover:text-brand-dark
              [&_figure]:my-8 [&_figure]:overflow-hidden [&_figure]:rounded-2xl [&_figure]:border [&_figure]:border-border
              [&_figure_img]:w-full [&_figure_img]:h-auto
              [&_figcaption]:bg-paper [&_figcaption]:px-4 [&_figcaption]:py-3 [&_figcaption]:text-center [&_figcaption]:text-sm [&_figcaption]:text-muted-foreground
              [&_.blog-cta]:my-10 [&_.blog-cta]:rounded-2xl [&_.blog-cta]:bg-brand-tint [&_.blog-cta]:p-6 [&_.blog-cta]:text-center
              [&_.blog-cta_h2]:mt-0 [&_.blog-cta_a]:inline-flex [&_.blog-cta_a]:items-center [&_.blog-cta_a]:justify-center [&_.blog-cta_a]:rounded-xl [&_.blog-cta_a]:bg-brand-red [&_.blog-cta_a]:px-6 [&_.blog-cta_a]:py-3 [&_.blog-cta_a]:font-semibold [&_.blog-cta_a]:!text-white [&_.blog-cta_a]:!no-underline [&_.blog-cta_a]:hover:bg-brand-dark">
              {(() => {
                // Banner after the 2nd paragraph; a jobs prompt after the 6th, when the article is that long.
                const html = sanitizeRichHtml(post.content);
                const cutAfter = (n: number, from = 0) => {
                  let cut = -1;
                  for (let i = 0, at = from; i < n; i++) {
                    const idx = html.indexOf("</p>", at);
                    if (idx < 0) return -1;
                    cut = idx + 4;
                    at = cut;
                  }
                  return cut;
                };
                const bannerCut = cutAfter(2);
                const ctaCut = bannerCut > 0 ? cutAfter(6) : -1;
                const jobsCta = (
                  <div className="not-prose my-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-paper p-6">
                    <span className="max-w-[440px] text-[17px] font-semibold text-ink">{L("Po kërkoni punë? Shikoni kush po punëson tani në Shqipëri.", "Looking for work? See who is hiring in Albania right now.")}</span>
                    <Link to="/jobs" className="flex h-12 items-center rounded-xl bg-brand-red px-5 font-semibold !text-white !no-underline transition-colors hover:bg-brand-dark">{L("Shfleto punët", "Browse jobs")}</Link>
                  </div>
                );
                if (bannerCut < 0) {
                  return (<><div dangerouslySetInnerHTML={{ __html: html }} /><BannerSlot placement="blog_post" className="not-prose my-8" /></>);
                }
                if (ctaCut < 0) {
                  return (<><div dangerouslySetInnerHTML={{ __html: html.slice(0, bannerCut) }} /><BannerSlot placement="blog_post" className="not-prose my-8" /><div dangerouslySetInnerHTML={{ __html: html.slice(bannerCut) }} /></>);
                }
                return (
                  <>
                    <div dangerouslySetInnerHTML={{ __html: html.slice(0, bannerCut) }} />
                    <BannerSlot placement="blog_post" className="not-prose my-8" />
                    <div dangerouslySetInnerHTML={{ __html: html.slice(bannerCut, ctaCut) }} />
                    {jobsCta}
                    <div dangerouslySetInnerHTML={{ __html: html.slice(ctaCut) }} />
                  </>
                );
              })()}
            </div>

            {post.tags && post.tags.length > 0 && (
              <div className="mt-10 flex max-w-[720px] flex-wrap gap-2 border-t border-border pt-6">
                {post.tags.map((tag: string) => (
                  <span key={tag} className="rounded-lg bg-paper px-3 py-1.5 text-sm text-ink-soft">#{tag}</span>
                ))}
              </div>
            )}
          </div>

          <aside className="flex max-w-[340px] flex-1 basis-[280px] flex-col gap-4 lg:sticky lg:top-24">
            {fbUrl && (
            <div data-fb-placement="blog_sidebar" className="relative flex flex-col gap-3.5 overflow-hidden rounded-[20px] border border-border bg-white p-[22px]">
              <span aria-hidden="true" className="absolute -bottom-16 -right-11 h-[130px] w-[130px] rounded-full bg-[#EAF2FE]" />
              <div className="relative flex items-center gap-3">
                <Facebook className="h-10 w-10 shrink-0 rounded-full bg-[#1877F2] p-2 text-white" />
                <span>
                  <strong className="block text-base">{L("Ju pëlqeu artikulli?", "Enjoyed this article?")}</strong>
                  <span className="text-[13px] text-ink-soft"><strong className="text-ink">4,000</strong> {L("persona e ndjekin tashmë", "people already follow")}</span>
                </span>
              </div>
              <p className="relative m-0 text-sm leading-relaxed text-ink-soft">{L("Ndiqni jobs.al në Facebook për artikuj të rinj dhe punët më të mira të ditës.", "Follow jobs.al on Facebook for new articles and the day's best jobs.")}</p>
              <a href={fbUrl} target="_blank" rel="noreferrer" className="relative flex h-11 items-center justify-center rounded-[10px] bg-[#1877F2] font-semibold text-white">{L("Ndiqni në Facebook", "Follow on Facebook")}</a>
            </div>
            )}
            {relatedPosts.length > 0 && (
              <div className="flex flex-col gap-3 rounded-[20px] bg-paper p-[22px]">
                <strong>{L(`Më shumë nga ${formatCategory(post.category)}`, `More ${formatCategory(post.category)}`)}</strong>
                {relatedPosts.map((rp) => (
                  <Link key={rp.id} to={`/blog/${rp.slug}`} className="border-t border-border pt-3 text-[15px] font-semibold leading-snug text-ink first-of-type:border-t-0 first-of-type:pt-0 hover:text-brand-red">
                    {rp.title}
                  </Link>
                ))}
              </div>
            )}
          </aside>
        </div>

        {relatedPosts.length > 0 && (
          <section className="border-t border-border bg-paper">
            <div className="mx-auto max-w-[1240px] px-4 py-14 min-[640px]:px-6 lg:px-8">
              <h2 className="reveal m-0 mb-6 font-display text-3xl tracking-[-1px]">{L("Artikuj të ngjashëm", "Related articles")}</h2>
              <div className="grid gap-6 sm:grid-cols-3">
                {relatedPosts.map((rp) => (
                  <Link key={rp.id} to={`/blog/${rp.slug}`} className="reveal group flex flex-col gap-3 text-ink">
                    <span className="block aspect-[3/2] overflow-hidden rounded-2xl bg-muted">
                      <img
                        src={getRelatedPostImage(rp)}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 motion-reduce:transition-none group-hover:scale-[1.03]"
                        onError={(e) => {
                          const fb = getRelatedPostFallback(rp);
                          if (!e.currentTarget.src.endsWith(fb)) e.currentTarget.src = fb;
                        }}
                      />
                    </span>
                    <span className="text-sm text-muted-foreground">{formatCategory(rp.category)} · {formatDate(rp.published_at)}</span>
                    <strong className="text-lg leading-snug group-hover:text-brand-red">{rp.title}</strong>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}

      </div>
    </>
  );
};

export default BlogPost;
