"use client";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, CircleAlert } from "lucide-react";
import { translate, type Locale } from "@/i18n";
import { formatMoney } from "@/lib/money";
import type { TimeRange } from "@/db/schema";
import type { Role, Service } from "@/lib/domain";
import type { Result } from "@/server/action";

export type Lookups = {
  user: { id: number; name: string; email: string; role: Role; specialty: "kine" | "nutrition" | null };
  cfg: {
    gymName: string; logoFileId: number | null; currencySymbol: string; currencyDecimals: number; phonePrefix: string; timeRanges: TimeRange[]; paymentMethods: string[]; iceDurations: number[];
    dayStart: number; dayEnd: number; lowSessions: number;
  };
  today: string;
  locale: Locale;
  demo: boolean;
  ocr: boolean;
  requests: number;
  categories: { id: number; name: string; color: string; archived: boolean }[];
  members: { id: number; name: string; categoryId: number; phone: string }[];
  staff: { id: number; name: string; role: Role; specialty: string | null }[];
  spaces: { id: number; name: string; kind: "room" | "kine" | "ice" | "office"; capacity: number }[];
  plans: { id: number; name: string; service: Service; coachingType: string; price: number; sessions: number | null; durationMonths: number; durationDays: number; categoryPrices: Record<number, number> }[];
  expenseCategories: { id: number; name: string }[];
  suppliers: { id: number; name: string }[];
  openInvoices: { id: number; number: string; client: string; label: string; rest: number; dueDate: string; memberId: number | null }[];
};
type Toast = { id: number; text: string; bad?: boolean };
type Ctx = Lookups & {
  t: (s: string) => string;
  money: (v: number, compact?: boolean) => string;
  cat: (id: number | null | undefined) => { name: string; color: string };
  toast: (text: string, bad?: boolean) => void;
};
const C = createContext<Ctx | null>(null);
export const useApp = () => {
  const c = useContext(C);
  if (!c) throw new Error("AppProvider manquant");
  return c;
};

export function AppProvider({ value, children }: { value: Lookups; children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);
  const toast = useCallback((text: string, bad?: boolean) => {
    const id = ++seq.current;
    setToasts((l) => [...l.slice(-2), { id, text, bad }]);
    setTimeout(() => setToasts((l) => l.filter((x) => x.id !== id)), bad ? 6000 : 3500);
  }, []);
  const ctx = useMemo<Ctx>(() => {
    const cats = new Map(value.categories.map((c) => [c.id, c]));
    return { ...value, toast, t: (s) => translate(value.locale, s), money: (v, compact) => formatMoney(v, value.cfg, { compact }), cat: (id) => cats.get(id ?? 0) ?? { name: "Toutes catégories", color: "#7b8591" } };
  }, [value, toast]);
  return (
    <C.Provider value={ctx}>
      {children}
      <Toaster toasts={toasts} />
    </C.Provider>
  );
}
/** `popover` place les messages au-dessus des fenêtres modales. */
function Toaster({ toasts }: { toasts: Toast[] }) {
  const ref = useCallback((el: HTMLDivElement | null) => { if (el && !el.matches(":popover-open")) el.showPopover(); }, []);
  return (
    <div key={toasts.at(-1)?.id ?? 0} ref={toasts.length ? ref : undefined} popover="manual" aria-live="polite" className="fixed inset-x-0 top-auto bottom-24 m-0 mx-auto w-fit max-w-[92vw] bg-transparent p-0 md:bottom-6">
      <div className="flex flex-col items-center gap-2">
        {toasts.map((x) => (
          <p key={x.id} role={x.bad ? "alert" : "status"} className="flex items-start gap-2 rounded-lg bg-ink px-4 py-3 text-sm font-medium text-bg shadow-lg">
            {x.bad ? <CircleAlert className="mt-px size-4.5 shrink-0" /> : <CheckCircle2 className="mt-px size-4.5 shrink-0" />}{x.text}
          </p>
        ))}
      </div>
    </div>
  );
}

/** Exécute une action serveur : état d'attente, message d'erreur ou de succès. */
export function useRun() {
  const { toast } = useApp();
  const [pending, setPending] = useState(false);
  const run = useCallback(async <T,>(p: Promise<Result<T>>, ok?: string | ((d: T) => string)): Promise<Result<T>> => {
    setPending(true);
    try {
      const r = await p;
      if (!r.ok) toast(r.error, true);
      else if (ok) toast(typeof ok === "string" ? ok : ok(r.data));
      return r;
    } catch {
      toast("Connexion interrompue. Vérifiez le réseau et réessayez.", true);
      return { ok: false, error: "réseau" };
    } finally {
      setPending(false);
    }
  }, [toast]);
  return { run, pending };
}
