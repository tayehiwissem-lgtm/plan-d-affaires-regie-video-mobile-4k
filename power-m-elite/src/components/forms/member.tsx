"use client";
import { useRouter } from "next/navigation";
import { saveMember } from "@/actions/members";
import { DAYS } from "@/lib/dates";
import { useApp } from "../app-context";
import { AutoForm, type Values } from "../form";

export function MemberForm({ initial, close }: { initial?: Values; close: () => void }) {
  const { categories, cfg, today } = useApp();
  const router = useRouter();
  const cats = categories.filter((c) => !c.archived || c.id === initial?.categoryId);
  return (
    <AutoForm
      initial={{ coachingType: "group", joinedOn: today, categoryId: cats[0]?.id, timePrefs: [], dayPrefs: [], ...initial }}
      submit={initial?.id ? "Enregistrer" : "Créer l'adhérent"}
      done={initial?.id ? "Fiche enregistrée." : "Adhérent créé."}
      onDone={(d) => { close(); if (!initial?.id) router.push(`/adherents/${(d as { id: number }).id}`); }}
      onSubmit={(v) => saveMember(v as never)}
      fields={[
        { name: "firstName", label: "Prénom", required: true, half: true }, { name: "lastName", label: "Nom", required: true, half: true },
        { name: "phone", label: "Téléphone", type: "tel", half: true, placeholder: `+${cfg.phonePrefix}` }, { name: "birthDate", label: "Date de naissance", type: "date", half: true },
        { name: "categoryId", label: "Catégorie", type: "select", numeric: true, options: cats.map((c) => ({ value: c.id, label: c.name })), half: true },
        { name: "coachingType", label: "Type de coaching", type: "select", options: [{ value: "group", label: "Groupe" }, { value: "private", label: "Privé" }, { value: "mixed", label: "Mixte" }], half: true },
        { name: "timePrefs", label: "Plages horaires préférées", type: "chips", options: cfg.timeRanges.map((r) => ({ value: r.key, label: r.label })) },
        { name: "timeNote", label: "Créneaux précis", placeholder: "Ex. 18h30 après le travail" },
        { name: "dayPrefs", label: "Jours favoris", type: "chips", options: DAYS.map((d, i) => ({ value: i + 1, label: d.slice(0, 3) })) },
        { name: "objectives", label: "Objectifs sportifs", type: "textarea", rows: 2 },
        { name: "medicalNotes", label: "Antécédents et précautions", type: "textarea", rows: 2, help: "Visible par les coachs et praticiens qui suivent l'adhérent." },
        { name: "email", label: "Email", type: "email", half: true }, { name: "joinedOn", label: "Date d'inscription", type: "date", required: true, half: true },
        { name: "photoFileId", label: "Photo", type: "file", purpose: "photo", accept: "image/*" },
      ]}
    />
  );
}
