import { eq } from "drizzle-orm";
import { users } from "@/db/schema";
import { homeOf, pageCtx } from "@/server/auth";
import { AccountScreen } from "@/screens/account";

export const metadata = { title: "Mon compte" };
export default async function Page() {
  const { user, db } = await pageCtx(["admin", "coach", "practitioner"], { allowTempPassword: true });
  const [u] = await db.select({ phone: users.phone }).from(users).where(eq(users.id, user.id));
  return <AccountScreen phone={u.phone} mustChange={user.mustChangePassword} home={homeOf(user.role)} />;
}
