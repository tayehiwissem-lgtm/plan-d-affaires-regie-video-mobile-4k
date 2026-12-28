declare module "*.sql" { const text: string; export default text; }
declare module "buffer/" { export { Buffer } from "node:buffer"; }
