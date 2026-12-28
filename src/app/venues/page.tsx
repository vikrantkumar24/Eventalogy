import { permanentRedirect } from "next/navigation";

export default function VenuesRedirectPage() {
  permanentRedirect("/browse?tab=venues");
}
