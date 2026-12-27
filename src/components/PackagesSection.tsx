import Link from "next/link";
import { ArrowRight } from "lucide-react";

export interface PublicPackageItem {
  id: string;
  name: string;
  description: string;
  price: number | null;
  discount: number;
  servicesCount: number;
}

interface PackagesSectionProps {
  packages: PublicPackageItem[];
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
}

export default function PackagesSection({
  packages,
  loading = false,
  error = false,
  onRetry,
}: PackagesSectionProps) {
  return (
    <section className="bg-background px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
      <div className="mx-auto max-w-6xl">
        {loading ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="animate-pulse rounded-2xl border border-borderLight bg-background p-6"
              >
                <div className="h-5 w-1/2 rounded bg-surfaceElevated" />
                <div className="mt-4 h-16 rounded bg-surfaceElevated" />
                <div className="mt-6 h-4 w-1/3 rounded bg-surfaceElevated" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-dashed border-borderLight bg-background p-10 text-center">
            <p className="text-base font-semibold text-textPrimary">
              Couldn&apos;t load packages right now
            </p>
            <p className="mt-1 text-sm text-textSecondary">
              Check your connection and try again.
            </p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="mt-4 rounded-xl bg-textPrimary px-5 py-2.5 text-sm font-semibold text-white"
              >
                Try again
              </button>
            )}
          </div>
        ) : packages.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-borderLight bg-background p-10 text-center">
            <p className="text-base font-semibold text-textPrimary">No packages listed yet</p>
            <p className="mt-1 text-sm text-textSecondary">
              Packages appear here once venues or partners publish them. You can still start a
              custom event brief in the planning studio.
            </p>
            <Link
              href="/#quick-brief"
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-accent-dark"
            >
              <span>Start with a quick brief</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {packages.map((pkg) => (
              <Link
                key={pkg.id}
                href={`/packages/${pkg.id}`}
                className="group flex flex-col rounded-[1.6rem] border border-ink/10 bg-white p-6 shadow-sm transition-colors hover:border-accent"
              >
                <p className="text-xs font-semibold text-brand-goldDark">
                  {pkg.servicesCount > 0
                    ? `${pkg.servicesCount} ${pkg.servicesCount === 1 ? "service" : "services"} included`
                    : "Event package"}
                </p>
                <h2 className="mt-2 text-xl font-bold text-textPrimary">{pkg.name}</h2>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-textSecondary">
                  {pkg.description || "Details are listed on the package page."}
                </p>
                <div className="mt-5 flex items-center justify-between border-t border-borderLight pt-4">
                  <span className="text-sm font-bold text-textPrimary">
                    {pkg.price ? `From ₹${pkg.price.toLocaleString("en-IN")}` : "Price on request"}
                  </span>
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand-goldDark">
                    <span>View package</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
