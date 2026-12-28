import { existsSync } from "node:fs";
import { getDb, migrateDb } from "@/db";
import { users } from "@/db/schema";
import { todayIn } from "@/lib/dates";
import { hashPassword } from "@/server/auth";
import { DEMO_PASSWORD, seedCatalog, seedDemo } from "@/server/seed";
import { getSettings } from "@/server/settings";

for (const f of [".env.local", ".env"]) if (existsSync(f)) process.loadEnvFile(f);
const mode = process.argv[2] ?? "--migrate-only";

await migrateDb();
console.log("Structure de la base à jour.");
const db = await getDb();
const [any] = await db.select({ id: users.id }).from(users).limit(1);
if (mode !== "--migrate-only" && any) console.log("La base contient déjà des comptes : aucune donnée ajoutée.");
else if (mode === "--demo") {
  await seedDemo(db, todayIn((await getSettings()).timezone));
  console.log(`Données de démonstration créées. Direction : malek@demo.tn, mot de passe : ${DEMO_PASSWORD}`);
} else if (mode === "--prod") {
  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password, ADMIN_NAME: name = "Coach Malek" } = process.env;
  if (!email?.includes("@") || !password || password.length < 8) {
    console.error("Définissez ADMIN_EMAIL et ADMIN_PASSWORD (8 caractères minimum) avant de lancer cette commande.");
    process.exit(1);
  }
  const passwordHash = await hashPassword(password);
  await db.transaction(async (tx) => {
    await seedCatalog(tx);
    await tx.insert(users).values({ name, email: email.trim().toLowerCase(), role: "admin", passwordHash });
  });
  console.log(`Compte de direction créé pour ${email}.`);
}
const close = (db as unknown as { $client: { close?: () => Promise<void>; end?: () => Promise<void> } }).$client;
await (close.close?.() ?? close.end?.());
process.exit(0);
