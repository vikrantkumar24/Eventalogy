import { redirect } from "next/navigation";
import { getStudioPublicUrl } from "@/lib/studioHost";

/**
 * Legacy main-domain Event tools route. The Studio app lives on its own host
 * (studio.eventalogy.com/event-tools), so this route only redirects there.
 */
export default async function StudioEventToolsRedirectPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") query.set(key, value);
  }
  const qs = query.toString();
  redirect(`${getStudioPublicUrl()}/event-tools${qs ? `?${qs}` : ""}`);
}
