"use client";
import { useActionState, useRef } from "react";
import { loginAction } from "@/actions/account";
import { ROLE_LABEL, type Role } from "@/lib/domain";

export function LoginForm({ demo }: { demo: { email: string; name: string; role: Role; specialty: string | null }[] }) {
  const [state, act, pending] = useActionState(loginAction, null);
  const mail = useRef<HTMLInputElement>(null), pass = useRef<HTMLInputElement>(null);
  return (
    <div className="mx-auto w-full max-w-sm">
      <form action={act} className="space-y-4">
        <h1>Connexion</h1>
        <div><label htmlFor="email" className="mb-1.5 block text-sm font-semibold">Email</label><input ref={mail} id="email" name="email" type="email" required autoComplete="username" className="field" /></div>
        <div><label htmlFor="password" className="mb-1.5 block text-sm font-semibold">Mot de passe</label><input ref={pass} id="password" name="password" type="password" required autoComplete="current-password" className="field" /></div>
        {state?.error && <p role="alert" className="rounded-md bg-bad/12 px-3 py-2.5 font-medium text-bad">{state.error}</p>}
        <button disabled={pending} className="min-h-12 w-full rounded-md bg-gold font-bold text-goldink disabled:opacity-60">{pending ? "Connexion…" : "Se connecter"}</button>
      </form>
      {demo.length > 0 && (
        <div className="mt-8 border-t border-line pt-4">
          <p className="mb-2 text-sm text-soft">Comptes de démonstration, mot de passe « demo-elite »</p>
          <div className="flex flex-wrap gap-2">{demo.map((d) => <button key={d.email} type="button" onClick={() => { mail.current!.value = d.email; pass.current!.value = "demo-elite"; mail.current!.form!.requestSubmit(); }} className="min-h-10 rounded-md border border-line bg-surface px-3 text-sm font-semibold hover:bg-raised">{d.role === "practitioner" ? (d.specialty === "kine" ? "Kiné" : "Nutritionniste") : ROLE_LABEL[d.role]}<span className="ms-1.5 font-normal text-soft">{d.name}</span></button>)}</div>
        </div>
      )}
    </div>
  );
}
