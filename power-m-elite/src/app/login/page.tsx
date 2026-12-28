import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { Logo } from "@/components/logo";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { getUser, homeOf } from "@/server/auth";
import { LoginForm } from "@/screens/login";

export const metadata = { title: "Connexion" };
export default async function Login() {
  const user = await getUser();
  if (user) redirect(homeOf(user.role));
  const demo = await (await getDb()).select({ email: users.email, name: users.name, role: users.role, specialty: users.specialty }).from(users).where(and(eq(users.demo, true), eq(users.active, true), eq(users.mustChangePassword, false))).orderBy(users.id);
  return (
    <main className="slats grid min-h-dvh items-center gap-10 px-5 py-10 md:grid-cols-[1.2fr_1fr] md:px-[8vw]">
      <Logo className="mx-auto w-full max-w-60 md:max-w-xl" />
      <LoginForm demo={demo} />
    </main>
  );
}
