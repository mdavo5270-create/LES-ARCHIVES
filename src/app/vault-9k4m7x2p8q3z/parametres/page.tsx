import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import {
  getAllowCustomRecharge,
  getFcfaPerCredit,
  getPaymentInstructions,
  getSetting,
  getTemporaryHours,
} from "@/lib/settings";
import { SettingsClient } from "./SettingsClient";

export default async function AdminParametresPage() {
  const admin = await requireAdminPermission("settings.manage");
  if (!admin) redirect("/vault-9k4m7x2p8q3z");

  const [
    fcfaPerCredit,
    temporaryAccessHours,
    allowCustomRecharge,
    paymentInstructions,
    identity,
  ] = await Promise.all([
    getFcfaPerCredit(),
    getTemporaryHours(),
    getAllowCustomRecharge(),
    getPaymentInstructions(),
    getSetting("platform_identity", {
      platformName: "LES ARCHIVES",
      logoUrl: "",
      faviconUrl: "",
      contactInfo: "+229 97 00 00 00 · support@lesarchives.com",
    }),
  ]);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-serif text-slate-900">Configuration générale</h1>
      <SettingsClient
        initial={{
          fcfaPerCredit,
          temporaryAccessHours,
          allowCustomRecharge,
          paymentInstructions,
          identity,
        }}
      />
    </div>
  );
}
