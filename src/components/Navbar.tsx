"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Menu, X, ChevronDown, ArrowRight, Sparkles } from "lucide-react";

const STUDIO_APP_URL = (process.env.NEXT_PUBLIC_STUDIO_URL || "https://studio.eventalogy.com").replace(/\/+$/, "");

interface NavItem {
  label: string;
  href: string;
  desc: string;
}

const DIRECT_LINKS = [
  { label: "Partners", href: "/browse" },
  { label: "Packages", href: "/pricing" },
  { label: "3D Studio", href: STUDIO_APP_URL },
];

const HOW_IT_WORKS_ITEMS: NavItem[] = [
  { label: "Protected Payments", href: "/escrow", desc: "Pay your way: 80-20, 30-50-20, 50-50 or 100%" },
  { label: "Cost guide", href: "/cost-estimator", desc: "How event budgets break down clearly" },
  { label: "FAQs", href: "/faqs", desc: "Quick answers on planning, quotes & refunds" },
  { label: "About Eventalogy", href: "/about", desc: "Our story and events across India" },
  { label: "Support", href: "/support", desc: "WhatsApp helpdesk and contact" },
];

export default function Navbar() {
  const pathname = usePathname();
  const isOnAppPage = pathname === "/app";
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const navRef = useRef<HTMLDivElement | null>(null);
  const hoverOpenedRef = useRef(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setMenuOpen(false);
    hoverOpenedRef.current = false;
  }, [pathname]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        hoverOpenedRef.current = false;
        setMobileMenuOpen(false);
      }
    };
    const onPointerDown = (event: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
        hoverOpenedRef.current = false;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, []);

  if (pathname?.startsWith("/masoom-sharma")) return null;

  return (
    <header
      className={`sticky top-0 z-50 w-full border-b bg-[#FAF8F5] transition-shadow ${
        scrolled ? "border-ink/15 shadow-sm" : "border-ink/10"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Brand Logo (also goes Home) */}
        <Link href="/" className="group flex shrink-0 items-center" aria-label="Eventalogy home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/eventalogy-logo.png"
            alt="Eventalogy — India ka apna event platform"
            className="h-9 w-auto object-contain transition-transform group-hover:scale-[1.02] sm:h-10"
          />
        </Link>

        {/* Clean Desktop Navigation: 3 direct links + 1 compact dropdown */}
        <nav className="hidden items-center gap-1 text-[14px] font-medium text-textSecondary lg:flex">
          {DIRECT_LINKS.map((item) => {
            const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-full px-4 py-2 transition-colors hover:bg-white hover:text-textPrimary ${
                  active ? "bg-white font-semibold text-textPrimary shadow-sm" : ""
                }`}
              >
                {item.label}
              </Link>
            );
          })}

          <div
            ref={navRef}
            className="relative"
            onMouseEnter={() => {
              hoverOpenedRef.current = true;
              setMenuOpen(true);
            }}
            onMouseLeave={() => {
              if (hoverOpenedRef.current) {
                hoverOpenedRef.current = false;
                setMenuOpen(false);
              }
            }}
          >
            <button
              type="button"
              aria-expanded={menuOpen}
              aria-haspopup="true"
              onClick={() => {
                if (hoverOpenedRef.current && menuOpen) {
                  hoverOpenedRef.current = false;
                  return;
                }
                hoverOpenedRef.current = false;
                setMenuOpen((prev) => !prev);
              }}
              className={`inline-flex items-center gap-1 rounded-full px-4 py-2 transition-colors hover:bg-white hover:text-textPrimary ${
                menuOpen ? "bg-white text-textPrimary" : ""
              }`}
            >
              <span>How it works</span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-textMuted transition-transform ${
                  menuOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {menuOpen && (
              <div className="absolute left-0 top-full z-50 w-72 pt-2">
                <div className="rounded-2xl border border-borderLight bg-white p-2 shadow-card">
                  {HOW_IT_WORKS_ITEMS.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMenuOpen(false)}
                      className="block rounded-xl px-3.5 py-2.5 transition-colors hover:bg-background"
                    >
                      <p className="text-xs font-bold text-textPrimary">{item.label}</p>
                      <p className="mt-0.5 text-[11px] leading-snug text-textSecondary">
                        {item.desc}
                      </p>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </nav>

        {/* Right Side: Only 2 clean actions */}
        <div className="hidden items-center gap-4 lg:flex">
          <Link
            href="/partner"
            className="text-[13px] font-semibold text-textSecondary transition-colors hover:text-[#996515]"
          >
            Join as a Partner
          </Link>
          {isOnAppPage ? (
            <a
              href={STUDIO_APP_URL}
              className="gradient-cta inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-bold text-white shadow-glow transition"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Launch Studio</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
          ) : (
            <Link
              href="/#quick-brief"
              className="gradient-cta inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-bold text-white shadow-glow transition"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Plan your event</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>

        {/* Mobile Hamburger */}
        <button
          type="button"
          aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileMenuOpen}
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-ink/10 bg-white text-textPrimary lg:hidden"
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Clean Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="border-t border-ink/10 bg-[#FAF8F5] px-4 pb-6 pt-4 shadow-xl lg:hidden">
          <div className="space-y-1">
            {DIRECT_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-between rounded-xl px-3.5 py-3 text-base font-bold text-textPrimary transition-colors hover:bg-white"
              >
                <span>{item.label}</span>
                <ArrowRight className="h-4 w-4 text-textMuted" />
              </Link>
            ))}
          </div>

          <div className="mt-4 border-t border-ink/10 pt-4">
            <p className="px-3.5 text-[11px] font-bold uppercase tracking-[0.16em] text-textMuted">
              How it works
            </p>
            <div className="mt-1.5 space-y-0.5">
              {HOW_IT_WORKS_ITEMS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="block rounded-xl px-3.5 py-2.5 text-sm font-medium text-textSecondary transition-colors hover:bg-white hover:text-textPrimary"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-2.5">
            <Link
              href="/#quick-brief"
              onClick={() => setMobileMenuOpen(false)}
              className="gradient-cta inline-flex w-full items-center justify-center gap-2 rounded-full py-3 text-sm font-bold text-white shadow-glow"
            >
              <Sparkles className="h-4 w-4" />
              <span>Plan your event</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/partner"
              onClick={() => setMobileMenuOpen(false)}
              className="inline-flex w-full items-center justify-center rounded-full border border-ink/15 bg-white py-2.5 text-sm font-semibold text-textPrimary"
            >
              Join as a Partner
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
