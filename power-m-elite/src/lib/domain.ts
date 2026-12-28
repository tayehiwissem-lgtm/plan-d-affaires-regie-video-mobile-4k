/** Vocabulaire partagé client/serveur. */
/** Le nom de famille est facultatif : certains adhérents ne sont connus que par un seul nom. */
export const fullName = (m: { firstName: string; lastName: string }) => `${m.firstName} ${m.lastName}`.trim();
export type Role = "admin" | "coach" | "practitioner" | "member";
export type Service = "coaching" | "nutrition" | "kine" | "ice";
export type Kind = "group" | "private" | "kine" | "ice" | "nutrition";
export type BookingStatus = "booked" | "waitlist" | "present" | "excused" | "unexcused" | "cancelled";
export type Activity = "group" | "private" | "nutrition" | "kine" | "ice" | "other";

export const ROLE_LABEL: Record<Role, string> = { admin: "Direction", coach: "Coach", practitioner: "Praticien", member: "Adhérent" };
export const SERVICE_LABEL: Record<Service, string> = { coaching: "Coaching", nutrition: "Suivi nutritionnel", kine: "Kinésithérapie", ice: "Bain de glace" };
export const KIND_LABEL: Record<Kind, string> = { group: "Coaching en groupe", private: "Coaching privé", kine: "Kinésithérapie", ice: "Bain de glace", nutrition: "Consultation nutrition" };
export const KIND_SHORT: Record<Kind, string> = { group: "Groupe", private: "Privé", kine: "Kiné", ice: "Glace", nutrition: "Nutrition" };
export const ACTIVITY_LABEL: Record<Activity, string> = { group: "Coaching en groupe", private: "Coaching privé", nutrition: "Nutrition", kine: "Kinésithérapie", ice: "Bain de glace", other: "Recettes diverses" };
export const COACHING_LABEL = { group: "Groupe", private: "Privé", mixed: "Mixte", any: "Groupe et privé" } as const;
export const BOOKING_LABEL: Record<BookingStatus, string> = { booked: "Inscrit", waitlist: "Liste d'attente", present: "Présent", excused: "Absent excusé", unexcused: "Absent non excusé", cancelled: "Annulé" };
export const FINANCING_LABEL = { capital: "Capital initial", contribution: "Apport d'associé", grant: "Subvention", loan: "Prêt" } as const;

export type MemberStatus = "active" | "expiring" | "expired" | "suspended" | "unpaid";
export const STATUS_LABEL: Record<MemberStatus, string> = { active: "Actif", expiring: "Bientôt expiré", expired: "Expiré", suspended: "Suspendu", unpaid: "En impayé" };
export const STATUS_TONE: Record<MemberStatus, Tone> = { active: "good", expiring: "warn", expired: "mute", suspended: "info", unpaid: "bad" };
export type Tone = "good" | "warn" | "bad" | "mute" | "info";

export type SubState = "active" | "upcoming" | "expired" | "exhausted" | "frozen" | "cancelled";
export const SUB_LABEL: Record<SubState, string> = { active: "En cours", upcoming: "À venir", expired: "Terminé", exhausted: "Séances épuisées", frozen: "Gelé", cancelled: "Résilié" };
export const SUB_TONE: Record<SubState, Tone> = { active: "good", upcoming: "info", expired: "mute", exhausted: "warn", frozen: "info", cancelled: "mute" };

export type PayStatus = "none" | "paid" | "partial" | "overdue";
export const PAY_LABEL: Record<PayStatus, string> = { none: "Aucune facture", paid: "À jour", partial: "Solde à venir", overdue: "En retard" };

export const kindToService = (k: Kind): Service => (k === "group" || k === "private" ? "coaching" : k);
export const HOLDING: BookingStatus[] = ["booked", "present", "excused", "unexcused"];

export const MEASURES = [
  ["weight", "Poids", "kg"], ["bodyFat", "Masse grasse", "%"], ["muscle", "Masse musculaire", "kg"], ["chest", "Poitrine", "cm"],
  ["waist", "Taille", "cm"], ["hips", "Hanches", "cm"], ["arm", "Bras", "cm"], ["thigh", "Cuisse", "cm"], ["height", "Stature", "cm"],
] as const;
