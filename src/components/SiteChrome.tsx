"use client";

import { usePathname } from "next/navigation";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ConciergeBar from "@/components/ConciergeBar";

/**
 * Hides the marketing site chrome inside the full-screen 3D Event Studio.
 */
export default function SiteChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "";
  const isFullScreenStudio =
    pathname === "/studio/3d" ||
    pathname.startsWith("/studio/3d/") ||
    pathname === "/3d-studio" ||
    pathname.startsWith("/3d-studio/") ||
    pathname === "/studio-app" ||
    pathname.startsWith("/studio-app/");
  const isAdminConsole = pathname === "/admin" || pathname.startsWith("/admin/");

  if (isFullScreenStudio || isAdminConsole) {
    return <>{children}</>;
  }

  return (
    <>
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
      <ConciergeBar />
    </>
  );
}
