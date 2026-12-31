import ChatPlanner from "@/components/studio/ChatPlanner";
import PlanWizard from "@/components/studio/PlanWizard";

export default async function StudioPlanPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const mode = typeof params.mode === "string" ? params.mode : "";
  if (mode === "form") return <PlanWizard />;
  return <ChatPlanner />;
}
