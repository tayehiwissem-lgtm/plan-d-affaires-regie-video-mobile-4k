/** Vrai dans la version qui s'exécute dans un artefact Claude (dossier claude/) : ni comptes, ni portail, ni liens publics. */
export const EMBED = process.env.NEXT_PUBLIC_EMBED === "1";
/** Adresse technique d'un membre de l'équipe sans email, jamais affichée. */
export const noEmail = () => `equipe-${Date.now().toString(36)}@sans-email.invalid`;
export const shownEmail = (e: string) => (e.endsWith(".invalid") ? "" : e);
