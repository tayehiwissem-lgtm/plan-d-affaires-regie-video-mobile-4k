"use client";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { changePassword, logoutAction, logoutOthers, updateProfile } from "@/actions/account";
import { useApp, useRun } from "@/components/app-context";
import { AutoForm } from "@/components/form";
import { Button, PageHead, Panel } from "@/components/ui";
import { ROLE_LABEL } from "@/lib/domain";

export function AccountScreen({ phone, mustChange, home }: { phone: string; mustChange: boolean; home: string }) {
  const { user } = useApp();
  const { run, pending } = useRun();
  const router = useRouter();
  const pw = (
    <Panel title={mustChange ? "Choisissez votre mot de passe" : "Mot de passe"}>
      {mustChange && <p className="mb-4">Votre mot de passe actuel est provisoire. Remplacez-le pour accéder à votre espace.</p>}
      <AutoForm inPage key={String(mustChange)} submit="Changer le mot de passe" done="Mot de passe changé." onDone={() => { if (mustChange) router.push(home); }} onSubmit={async (v) => (v.next === v.confirm ? changePassword({ current: v.current, next: v.next }) : { ok: false as const, error: "Les deux nouveaux mots de passe sont différents." })}
        fields={[{ name: "current", label: mustChange ? "Mot de passe provisoire" : "Mot de passe actuel", type: "password", required: true, autoComplete: "current-password" }, { name: "next", label: "Nouveau mot de passe", type: "password", required: true, autoComplete: "new-password", help: "8 caractères au minimum." }, { name: "confirm", label: "Répétez le nouveau mot de passe", type: "password", required: true, autoComplete: "new-password" }]} />
    </Panel>
  );
  return (
    <>
      <PageHead title="Mon compte" sub={`${user.email}, ${ROLE_LABEL[user.role].toLowerCase()}`} />
      <div className="max-w-2xl space-y-5">
        {mustChange ? pw : <>
          {user.role !== "member" && <Panel title="Profil"><AutoForm inPage initial={{ name: user.name, phone }} submit="Enregistrer" done="Profil enregistré." onSubmit={(v) => updateProfile({ name: v.name, phone: v.phone })} fields={[{ name: "name", label: "Nom", required: true }, { name: "phone", label: "Téléphone", type: "tel" }]} /></Panel>}
          {pw}
          <Panel title="Appareils connectés"><p className="mb-4">Téléphone perdu ou poste partagé : fermez toutes les autres sessions.</p><div className="flex flex-wrap gap-2"><Button pending={pending} onClick={() => run(logoutOthers({}), "Les autres appareils sont déconnectés.")}>Déconnecter les autres appareils</Button><form action={logoutAction}><Button type="submit" variant="ghost" icon={LogOut}>Se déconnecter</Button></form></div></Panel>
        </>}
      </div>
    </>
  );
}
