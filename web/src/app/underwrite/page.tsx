import { UnderwriteForm } from "./underwrite-form";
import { getConfig, hasLlm } from "@/lib/config";
import { IDS } from "@/lib/contracts/ids";

export const dynamic = "force-dynamic";

export default function Page() {
  const config = getConfig();
  return (
    <UnderwriteForm
      demoMode={!hasLlm()}
      sample={{
        name: "Treasury Bill Fund",
        issuerName: "Haircut Demo Issuer",
        assetCode: IDS.collateralAssetCode,
        assetIssuer: IDS.collateralAssetIssuer,
        sacAddress: IDS.collateralSac,
      }}
    />
  );
}
