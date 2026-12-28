import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { AppProvider } from "@/components/app-context";
import { PortalHeader } from "@/screens/portal";
import { isLocale } from "@/i18n";
import { pageCtx } from "@/server/auth";
import { loadLookups } from "@/server/lookups";

export const metadata = { title: "Mon espace" };
export default async function PortalLayout({ children }: { children: ReactNode }) {
  const { user, db, cfg } = await pageCtx(["member"], { allowTempPassword: true });
  const l = (await cookies()).get("locale")?.value;
  return <AppProvider value={await loadLookups(db, user, cfg, isLocale(l) ? l : "fr")}><PortalHeader /><main className="mx-auto max-w-3xl px-4 pt-5 pb-28">{children}</main></AppProvider>;
}
