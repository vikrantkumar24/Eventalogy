import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Web Studio, 3D Event Studio & Partner App",
  description:
    "Clients and admins plan in the browser with the Eventalogy Web Studio and 3D Event Studio. Vendors and venues register, onboard and manage bookings in the Eventalogy Partner app at app.eventalogy.com.",
  alternates: { canonical: "/app" },
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return children;
}
