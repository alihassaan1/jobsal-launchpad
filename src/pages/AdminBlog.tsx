import { useState, useEffect, useMemo } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate } from "@/lib/router";
import { supabase } from "@/integrations/supabase/client";
import { useSearchParams } from "react-router-dom";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Plus, Pencil, Trash2, Eye, Loader2, ArrowUpDown, ArrowUp, ArrowDown, AlertTriangle, Search, MoreHorizontal } from "lucide-react";
import { AdminPage, PageHeader, StatGrid, StatCard, Card, Tabs, FilterBar, Tag, Empty, th, td, tableCls, theadCls, trCls, inputCls, btnPrimary, btnSm } from "@/components/admin/ui";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { CreatePostDialog } from "@/components/CreatePostDialog";
import { EditPostDialog } from "@/components/EditPostDialog";

type SortKey = 'title' | 'category' | 'language' | 'views_count' | 'created_at';
type SortDirection = 'asc' | 'desc';

interface Post {
  id: string;
  title: string;
  slug: string;
  content: string;
  excerpt: string | null;
  featured_image: string | null;
  category: string;
  tags: string[] | null;
  meta_keywords: string[] | null;
  language: string;
  is_published: boolean;
  meta_title: string | null;
  meta_description: string | null;
  views_count: number;
  created_at: string;
  profiles?: { full_name: string | null };
}

const AdminBlog = () => {
  const { user, userRole } = useAuth();
  const navigate = useNavigate();
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [togglingPublish, setTogglingPublish] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('created_at');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  const sortedPosts = useMemo(() => {
    const sorted = [...posts];
    sorted.sort((a, b) => {
      let comparison = 0;
      switch (sortKey) {
        case 'title':
          comparison = a.title.localeCompare(b.title);
          break;
        case 'category':
          comparison = a.category.localeCompare(b.category);
          break;
        case 'language':
          comparison = a.language.localeCompare(b.language);
          break;
        case 'views_count':
          comparison = a.views_count - b.views_count;
          break;
        case 'created_at':
          comparison = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
          break;
      }
      return sortDirection === 'asc' ? comparison : -comparison;
    });
    return sorted;
  }, [posts, sortKey, sortDirection]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDirection('asc');
    }
  };

  const SortIcon = ({ column }: { column: SortKey }) => {
    if (sortKey !== column) return <ArrowUpDown className="ml-1 h-3 w-3 text-muted-foreground/70" />;
    return sortDirection === 'asc'
      ? <ArrowUp className="ml-1 h-3 w-3 text-primary" />
      : <ArrowDown className="ml-1 h-3 w-3 text-primary" />;
  };

  useEffect(() => {
    const allowedRoles = ['admin'];
    if (!userRole || !allowedRoles.includes(userRole)) {
      navigate('/');
      toast.error("Access denied");
      return;
    }
    fetchPosts();
  }, [userRole]);

  const fetchPosts = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('posts')
      .select('*, profiles!posts_author_id_fkey(full_name)')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching posts:', error);
      toast.error("Failed to load posts");
    } else if (data) {
      setPosts(data as Post[]);
    }
    setLoading(false);
  };

  const togglePublish = async (post: Post) => {
    setTogglingPublish(post.id);
    
    const newPublishedState = !post.is_published;
    const updateData: any = {
      is_published: newPublishedState,
      updated_at: new Date().toISOString()
    };

    // Set published_at when publishing for first time
    if (newPublishedState && !post.is_published) {
      updateData.published_at = new Date().toISOString();
    }

    const { error } = await supabase
      .from('posts')
      .update(updateData)
      .eq('id', post.id);

    if (error) {
      toast.error("Failed to update post status");
    } else {
      toast.success(newPublishedState ? "Post published!" : "Post unpublished");
      fetchPosts();
    }
    setTogglingPublish(null);
  };

  const deletePost = async (id: string) => {
    if (!confirm('Are you sure you want to delete this post?')) return;

    const { error } = await supabase
      .from('posts')
      .delete()
      .eq('id', id);

    if (error) {
      toast.error("Failed to delete post");
    } else {
      toast.success("Post deleted successfully");
      fetchPosts();
    }
  };

  const openEditDialog = (post: Post) => {
    setSelectedPost(post);
    setEditDialogOpen(true);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const [params, setParams] = useSearchParams();
  const [view, setView] = useState<"published" | "drafts" | "all">("published");
  const [search, setSearch] = useState(params.get("q") || "");
  const [cat, setCat] = useState("any");
  const [lang, setLang] = useState("any");
  const categories = useMemo(() => [...new Set(posts.map((p) => p.category).filter(Boolean))].sort(), [posts]);
  const published = posts.filter((p) => p.is_published);
  const month = new Date();
  const thisMonth = published.filter((p) => { const d = new Date(p.created_at); return d.getMonth() === month.getMonth() && d.getFullYear() === month.getFullYear(); });
  const totalViews = posts.reduce((s, p) => s + (p.views_count || 0), 0);
  const top = [...published].sort((a, b) => (b.views_count || 0) - (a.views_count || 0))[0];
  const noImage = posts.filter((p) => !p.featured_image).length;
  const shown = sortedPosts.filter((p) => {
    if (view === "published" && !p.is_published) return false;
    if (view === "drafts" && p.is_published) return false;
    if (cat !== "any" && p.category !== cat) return false;
    if (lang !== "any" && p.language !== lang) return false;
    const q = search.trim().toLowerCase();
    return !q || `${p.title} ${p.slug}`.toLowerCase().includes(q);
  });
  const sortBtn = (key: SortKey, label: string) => (
    <button type="button" onClick={() => handleSort(key)} className="inline-flex items-center uppercase">{label}<SortIcon column={key} /></button>
  );

  return (
    <AdminPage>
      <PageHeader title="Blog" sub="Articles on jobs.al/blog, in Albanian and English."
        actions={<button type="button" className={btnPrimary} onClick={() => setCreateDialogOpen(true)}><Plus className="h-4 w-4" />New post</button>} />
      <StatGrid>
        <StatCard label="Published" value={published.length} hint={`+${thisMonth.length} this month`} active={view === "published"} onClick={() => setView("published")} />
        <StatCard label="Drafts" value={posts.length - published.length} hint="not visible yet" active={view === "drafts"} onClick={() => setView("drafts")} />
        <StatCard label="Views, all time" value={totalViews.toLocaleString("en-US")} hint="across every article" />
        <StatCard label="Most read" value={<span className="line-clamp-1 text-[20px]">{top ? top.title.split(/[:?]/)[0] : "·"}</span>} hint={top ? `${(top.views_count || 0).toLocaleString("en-US")} views` : ""} />
      </StatGrid>

      <CreatePostDialog open={createDialogOpen} onOpenChange={setCreateDialogOpen} onSuccess={fetchPosts} userId={user?.id || ''} />
      <EditPostDialog open={editDialogOpen} onOpenChange={setEditDialogOpen} onSuccess={fetchPosts} post={selectedPost} />

      <Card>
        <Tabs value={view} onChange={setView} tabs={[{ key: "published", label: "Published", count: published.length }, { key: "drafts", label: "Drafts", count: posts.length - published.length }, { key: "all", label: "All", count: posts.length }]} />
        <FilterBar>
          <label className={cn(inputCls, "flex flex-[1_1_240px] items-center gap-2")}>
            <Search className="h-4 w-4 text-muted-foreground" />
            <input value={search} onChange={(e) => { setSearch(e.target.value); if (params.get("q")) setParams({}, { replace: true }); }} placeholder="Search title" className="h-full min-w-0 flex-1 bg-transparent outline-none" />
          </label>
          <Select value={cat} onValueChange={setCat}><SelectTrigger className="h-[38px] w-[170px] rounded-[10px]"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="any">Category: any</SelectItem>{categories.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select>
          <Select value={lang} onValueChange={setLang}><SelectTrigger className="h-[38px] w-[150px] rounded-[10px]"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="any">Language: any</SelectItem><SelectItem value="sq">Albanian</SelectItem><SelectItem value="en">English</SelectItem></SelectContent></Select>
          {noImage > 0 && <span className="text-[13px] text-[#8A5300]"><AlertTriangle className="mr-1 inline h-3.5 w-3.5" />{noImage} post{noImage === 1 ? " has" : "s have"} no featured image</span>}
        </FilterBar>
        {loading ? <p className="p-6 text-sm text-muted-foreground">Loading posts…</p> : shown.length === 0 ? <Empty title="No posts here">Try another tab or filter.</Empty> : (
          <div className="overflow-x-auto">
            <table className={tableCls}>
              <thead className={theadCls}><tr>
                <th className={th}>{sortBtn("title", "Post")}</th><th className={cn(th, "hidden md:table-cell")}>{sortBtn("category", "Category")}</th>
                <th className={cn(th, "hidden sm:table-cell")}>{sortBtn("language", "Language")}</th><th className={cn(th, "hidden lg:table-cell")}>{sortBtn("created_at", "Date")}</th>
                <th className={cn(th, "hidden sm:table-cell")}>{sortBtn("views_count", "Views")}</th><th className={th}>Published</th><th className={th} />
              </tr></thead>
              <tbody>
                {shown.map((post) => (
                  <tr key={post.id} className={trCls}>
                    <td className={cn(td, "min-w-[260px]")}>
                      <div className="flex items-center gap-3">
                        <span className="h-11 w-16 shrink-0 overflow-hidden rounded-[10px] bg-[#F1EFEB]">{post.featured_image ? <img src={post.featured_image} alt="" className="h-full w-full object-cover" loading="lazy" /> : <span className="grid h-full place-items-center"><AlertTriangle className="h-4 w-4 text-[#C98A00]" /></span>}</span>
                        <span className="min-w-0"><strong className="line-clamp-2 text-sm leading-snug text-ink">{post.title}</strong><span className="block truncate text-[13px] text-muted-foreground">/blog/{post.slug}</span></span>
                      </div>
                    </td>
                    <td className={cn(td, "hidden md:table-cell")}>{post.category}</td>
                    <td className={cn(td, "hidden sm:table-cell")}><Tag>{post.language === "en" ? "English" : "Shqip"}</Tag></td>
                    <td className={cn(td, "hidden whitespace-nowrap text-muted-foreground lg:table-cell")}>{formatDate(post.created_at)}</td>
                    <td className={cn(td, "hidden sm:table-cell")}>{(post.views_count || 0).toLocaleString("en-US")}</td>
                    <td className={td}><span className="flex items-center gap-2"><Switch checked={post.is_published} onCheckedChange={() => togglePublish(post)} disabled={togglingPublish === post.id} aria-label="Published" />{togglingPublish === post.id && <Loader2 className="h-3 w-3 animate-spin" />}</span></td>
                    <td className={cn(td, "whitespace-nowrap text-right")}>
                      <button type="button" className={btnSm} onClick={() => openEditDialog(post)}><Pencil className="h-3.5 w-3.5" />Edit</button>
                      <DropdownMenu>
                        <DropdownMenuTrigger aria-label="More" className="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[#F1EFEB]"><MoreHorizontal className="h-4 w-4" /></DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                          {post.is_published && <DropdownMenuItem onClick={() => window.open(`/blog/${post.slug}`, "_blank")}><Eye className="mr-2 h-4 w-4" />View on site</DropdownMenuItem>}
                          <DropdownMenuItem onClick={() => deletePost(post.id)} className="text-brand-red"><Trash2 className="mr-2 h-4 w-4" />Delete</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </AdminPage>
  );
};

export default AdminBlog;
