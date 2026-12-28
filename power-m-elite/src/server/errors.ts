/** Erreur métier dont le message est destiné à l'utilisateur. */
export class UserError extends Error {
  constructor(message: string, readonly data?: unknown) {
    super(message);
  }
}
