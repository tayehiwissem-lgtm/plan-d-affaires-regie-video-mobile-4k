import "@fontsource-variable/archivo/wdth.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { PwaRegister } from "@/components/pwa";
import { isLocale, LOCALES } from "@/i18n";

export const metadata: Metadata = {
  title: { default: "Power M Elite", template: "%s, Power M Elite" }, description: "Gestion de la salle Power M Elite : planning, adhérents, suivi et finances.", applicationName: "Power M Elite",
  manifest: "/manifest.webmanifest", icons: { icon: "/icons/icon.svg", apple: "/icons/apple-touch-icon.png" }, appleWebApp: { capable: true, title: "Power M Elite", statusBarStyle: "black-translucent" }, robots: { index: false },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#12161c" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  const l = jar.get("locale")?.value, locale = isLocale(l) ? l : "fr";
  return (
    <html lang={locale} dir={LOCALES[locale].dir} data-theme={jar.get("theme")?.value === "light" ? "light" : "dark"}>
      <body>{children}<PwaRegister /></body>
    </html>
  );
}
