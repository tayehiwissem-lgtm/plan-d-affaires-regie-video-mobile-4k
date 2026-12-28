import type { Kind } from "@/lib/domain";
import type { SessionUser } from "./auth";
/** Demandes du portail qu'un profil peut traiter */
export const requestKinds = (u: SessionUser): Kind[] => (u.role === "admin" ? ["private", "kine", "ice", "group", "nutrition"] : u.role === "coach" ? ["private", "ice"] : u.role === "practitioner" && u.specialty ? [u.specialty] : []);
