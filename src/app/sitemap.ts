import type { MetadataRoute } from "next";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "https://api.eventalogy.com";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || "https://eventalogy.com").replace(/\/+$/, "");
  const now = new Date();

  const routes: Array<{ path: string; priority: number; changeFrequency: "daily" | "weekly" | "monthly" }> = [
    { path: "", priority: 1.0, changeFrequency: "daily" },
    { path: "/browse", priority: 0.9, changeFrequency: "daily" },
    { path: "/services", priority: 0.9, changeFrequency: "weekly" },
    { path: "/cost-estimator", priority: 0.85, changeFrequency: "weekly" },
    { path: "/escrow", priority: 0.85, changeFrequency: "monthly" },
    { path: "/refund-policy", priority: 0.7, changeFrequency: "monthly" },
    { path: "/partner", priority: 0.85, changeFrequency: "weekly" },
    { path: "/app", priority: 0.85, changeFrequency: "weekly" },
    { path: "/pricing", priority: 0.8, changeFrequency: "weekly" },
    { path: "/masoom-sharma", priority: 0.85, changeFrequency: "daily" },
    { path: "/about", priority: 0.7, changeFrequency: "monthly" },
    { path: "/team", priority: 0.6, changeFrequency: "monthly" },
    { path: "/careers", priority: 0.6, changeFrequency: "weekly" },
    { path: "/testimonials", priority: 0.7, changeFrequency: "monthly" },
    { path: "/support", priority: 0.6, changeFrequency: "monthly" },
    { path: "/faqs", priority: 0.75, changeFrequency: "monthly" },
    { path: "/contact", priority: 0.7, changeFrequency: "monthly" },
    { path: "/technology", priority: 0.65, changeFrequency: "monthly" },
    { path: "/releases", priority: 0.65, changeFrequency: "weekly" },
    { path: "/resources/blog", priority: 0.7, changeFrequency: "weekly" },
    { path: "/resources/case-studies", priority: 0.75, changeFrequency: "monthly" },
    { path: "/resources/templates", priority: 0.7, changeFrequency: "monthly" },
    { path: "/privacy", priority: 0.3, changeFrequency: "monthly" },
    { path: "/terms", priority: 0.3, changeFrequency: "monthly" },
  ];

  const entries: MetadataRoute.Sitemap = routes.map((r) => ({
    url: `${base}${r.path}`,
    lastModified: now,
    changeFrequency: r.changeFrequency,
    priority: r.priority,
  }));

  // Best-effort dynamic catalog URLs (safe timeout so builds never hang)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(`${API_BASE}/api/public/catalog?tab=all&limit=40`, {
      signal: controller.signal,
      next: { revalidate: 3600 },
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json().catch(() => null);
      const list = [
        ...(Array.isArray(data?.venues) ? data.venues : []),
        ...(Array.isArray(data?.vendors) ? data.vendors : []),
      ];
      for (const item of list) {
        if (item?.id) {
          entries.push({
            url: `${base}/browse/${encodeURIComponent(String(item.id))}`,
            lastModified: now,
            changeFrequency: "weekly",
            priority: 0.65,
          });
        }
      }
    }
  } catch {
    // Graceful fallback to static entries
  }

  return entries;
}
