"use client";

import { useCallback, useEffect, useState } from "react";
import PackagesSection, { type PublicPackageItem } from "@/components/PackagesSection";

export default function PricingClientView() {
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
    <PackagesSection
      packages={packages}
      loading={loading}
      error={error}
      onRetry={loadPackages}
    />
  );
}
