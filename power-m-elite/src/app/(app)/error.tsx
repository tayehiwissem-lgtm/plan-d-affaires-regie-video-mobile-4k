"use client";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <div className="max-w-md space-y-3 py-10"><h1>Cet écran n&apos;a pas pu s&apos;afficher</h1><p className="text-soft">Vos données sont intactes. Réessayez ; si le problème persiste, vérifiez la connexion à la base de données.</p><button onClick={reset} className="min-h-11 rounded-md bg-gold px-4 font-semibold text-goldink">Réessayer</button></div>;
}
