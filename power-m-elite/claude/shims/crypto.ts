export const randomUUID = () => crypto.randomUUID();
export const randomBytes = (n: number) => Buffer.from(crypto.getRandomValues(new Uint8Array(n)));
export const createHash = (): never => { throw new Error("indisponible dans l'artefact"); };
