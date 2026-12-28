import { permanentRedirect } from "next/navigation";

export default function VendorsRedirectPage() {
  permanentRedirect("/browse?tab=vendors");
}
