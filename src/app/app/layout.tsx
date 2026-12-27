import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Web Studio, 3D Wedding Studio & Partner App",
  description:
    "Clients and admins plan in the browser with the Eventalogy Web Studio and 3D Wedding Studio. Vendors and venues onboard and manage bookings in the Eventalogy Partner Android app.",
  alternates: { canonical: "/app" },
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return children;
}
