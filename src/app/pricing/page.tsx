"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import PackagesSection, { type PublicPackageItem } from "@/components/PackagesSection";
import PageHero from "@/components/PageHero";

export default function PricingPage() {
  const [packages, setPackages] = useState<PublicPackageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const loadPackages = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await fetch("/api/catalog?tab=all&limit=12");
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) throw new Error("failed");
      const list: PublicPackageItem[] = Array.isArray(data.packages)
        ? data.packages.map((p: any) => ({
            id: String(p.id || ""),
            name: String(p.name || "Event package"),
            description: String(p.description || ""),
            price: typeof p.price === "number" ? p.price : null,
            discount: typeof p.discount === "number" ? p.discount : 0,
            servicesCount: typeof p.servicesCount === "number" ? p.servicesCount : 0,
          }))
        : [];
      setPackages(list.filter((p) => p.id));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPackages();
  }, [loadPackages]);

  return (
    <div className="bg-background text-textPrimary">
      <PageHero
        eyebrow="Packages"
        title="Packages listed on Eventalogy"
        subtitle="Packages are published by venues and partners. Prices, inclusions and availability are confirmed in a quote before you book — or start a custom brief if nothing fits."
      >
        <div className="flex flex-wrap gap-3">
          <Link
            href="/#quick-brief"
            className="gradient-cta inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold text-white shadow-glow transition"
          >
            <Sparkles className="h-4 w-4" />
            <span>Plan your event</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <a
            href="#live-packages"
            className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white/85 px-6 py-3 text-sm font-bold text-textPrimary transition-colors hover:border-accent hover:bg-white"
          >
            <span>See priced packages ↓</span>
          </a>
          <Link
            href="/browse"
            className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white/80 px-6 py-3 text-sm font-bold text-textPrimary transition-colors hover:border-ink/35 hover:bg-white"
          >
            <span>Browse Partners</span>
          </Link>
        </div>
      </PageHero>
      <PackagesSection
        packages={packages}
        loading={loading}
        error={error}
        onRetry={loadPackages}
      />
    </div>
  );
}
