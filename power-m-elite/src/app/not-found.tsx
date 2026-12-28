import Link from "next/link";
export default function NotFound() {
  return <main className="slats grid min-h-dvh place-items-center p-6"><div className="max-w-sm space-y-3"><h1>Page introuvable</h1><p className="text-soft">L&apos;adresse a changé ou l&apos;élément a été supprimé.</p><Link href="/" className="inline-flex min-h-11 items-center rounded-md bg-gold px-4 font-semibold text-goldink">Retour à l&apos;accueil</Link></div></main>;
}
