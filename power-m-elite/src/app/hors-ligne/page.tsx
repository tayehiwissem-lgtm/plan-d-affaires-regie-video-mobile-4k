export default function Offline() {
  return (
    <main className="slats grid min-h-dvh place-items-center p-6">
      <div className="max-w-sm space-y-3"><h1>Pas de connexion</h1><p className="text-soft">Le planning et les paiements ont besoin du réseau pour rester exacts. Reconnectez-vous puis rechargez.</p><a href="/" className="inline-flex min-h-11 items-center rounded-md bg-gold px-4 font-semibold text-goldink">Recharger</a></div>
    </main>
  );
}
