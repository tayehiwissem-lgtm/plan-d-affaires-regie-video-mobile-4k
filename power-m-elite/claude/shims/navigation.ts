import { createContext, useContext } from "react";
import { router } from "../router";
export class Redirect extends Error { constructor(readonly to: string) { super("redirect"); } }
export class NotFound extends Error {}
export const redirect = (to: string): never => { throw new Redirect(to); };
export const notFound = (): never => { throw new NotFound("not found"); };
export const PathContext = createContext("/");
export const usePathname = () => useContext(PathContext).split("?")[0];
export const useRouter = () => router;
