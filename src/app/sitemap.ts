import type { MetadataRoute } from "next";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "https://api.eventalogy.com";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || "https://eventalogy.com").replace(/\/+$/, "");
  const now = new Date();

  const routes: Array<{ path: string; priority: number; changeFrequency: "daily" | "weekly" | "monthly" }> = [
    { path: "", priority: 1.0, changeFrequency: "daily" },
    { path: "/browse", priority: 0.95, changeFrequency: "daily" },
    { path: "/services", priority: 0.9, changeFrequency: "weekly" },
    { path: "/pricing", priority: 0.9, changeFrequency: "weekly" },
    { path: "/partner", priority: 0.85, changeFrequency: "weekly" },
    { path: "/app", priority: 0.85, changeFrequency: "weekly" },
    { path: "/about", priority: 0.8, changeFrequency: "monthly" },
    { path: "/resources", priority: 0.8, changeFrequency: "weekly" },
    { path: "/support", priority: 0.8, changeFrequency: "monthly" },
    { path: "/releases", priority: 0.7, changeFrequency: "weekly" },
    { path: "/download", priority: 0.4, changeFrequency: "monthly" },
    { path: "/masoom-sharma", priority: 0.85, changeFrequency: "daily" },
    { path: "/privacy", priority: 0.3, changeFrequency: "monthly" },
    { path: "/terms", priority: 0.3, changeFrequency: "monthly" },
    { path: "/partner-terms", priority: 0.3, changeFrequency: "monthly" },
    { path: "/account-deletion", priority: 0.3, changeFrequency: "monthly" },
  ];

  const entries: MetadataRoute.Sitemap = routes.map((r) => ({
    url: `${base}${r.path}`,
    lastModified: now,
    changeFrequency: r.changeFrequency,
    priority: r.priority,
  }));

  // Best-effort dynamic catalog URLs (venues + vendors in parallel, safe timeout)
  const fetchTab = async (tab: "venues" | "vendors") => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetch(`${API_BASE}/api/public/catalog?tab=${tab}&limit=48`, {
        signal: controller.signal,
        next: { revalidate: 3600 },
      });
      if (!res.ok) return [];
      const data = await res.json().catch(() => null);
      return Array.isArray(data?.[tab]) ? data[tab] : [];
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    const [venues, vendors] = await Promise.all([fetchTab("venues"), fetchTab("vendors")]);
    const seen = new Set<string>();
    for (const item of [...venues, ...vendors]) {
      const id = item?.id ? String(item.id) : "";
      if (!id || seen.has(id)) continue;
      seen.add(id);
      entries.push({
        url: `${base}/browse/${encodeURIComponent(id)}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.65,
      });
    }
  } catch {
    // Graceful fallback to static entries
  }

  return entries;
}
