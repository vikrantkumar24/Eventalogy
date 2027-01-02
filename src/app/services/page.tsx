import type { Metadata } from "next";
import CeoEventCatalog from "@/components/CeoEventCatalog";
import ServicesPastEvents from "@/components/ServicesPastEvents";
import ServicesClientView from "@/components/ServicesClientView";

export const metadata: Metadata = {
  title: "Our Services | Corporate, Weddings, Sports, Birthdays & 50+ Event Types",
  description:
    "A complete suite of event services — Corporate Events, Weddings, Sports Events, Birthday Parties, government & civic programmes, traditional rituals, festivals, expos, and live entertainment.",
  alternates: { canonical: "/services" },
};

export default function ServicesPage() {
  return (
    <div className="bg-background font-outfit text-textPrimary">
      <CeoEventCatalog />

      <ServicesPastEvents />

      <ServicesClientView />
    </div>
  );
}
