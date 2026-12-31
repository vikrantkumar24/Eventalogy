import { redirect } from "next/navigation";
import { getStudioPublicUrl } from "@/lib/studioHost";

/**
 * Legacy main-domain editor route. The studio app now lives on its own host,
 * so this route only redirects to Studio entry/login (never renders the editor).
 */
export default async function Studio3DPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const designId = typeof params.designId === "string" ? params.designId : "";
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") query.set(key, value);
  }
  const base = getStudioPublicUrl();
  const targetPath = designId ? "/workspace" : "/";
  const qs = query.toString();
  redirect(`${base}${targetPath}${qs ? `?${qs}` : ""}`);
}
