import { UnderwriteForm } from "./underwrite-form";
import { getConfig, hasLlm } from "@/lib/config";

export const dynamic = "force-dynamic";

export default function Page() {
  const config = getConfig();
  return <UnderwriteForm demoMode={!hasLlm()} />;
}
