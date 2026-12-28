import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { AppProvider } from "@/components/app-context";
import { Shell } from "@/components/shell";
import { isLocale } from "@/i18n";
import { pageCtx } from "@/server/auth";
import { loadLookups } from "@/server/lookups";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const { user, db, cfg } = await pageCtx(["admin", "coach", "practitioner"], { allowTempPassword: true });
  const l = (await cookies()).get("locale")?.value;
  return <AppProvider value={await loadLookups(db, user, cfg, isLocale(l) ? l : "fr")}><Shell>{children}</Shell></AppProvider>;
}
