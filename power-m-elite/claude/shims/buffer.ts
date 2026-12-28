import { Buffer as B } from "buffer/";
// Encodage absent de cette version pour navigateur
const plain = B.prototype.toString;
B.prototype.toString = function (enc?: BufferEncoding, a?: number, b?: number) {
  return enc === "base64url" ? plain.call(this, "base64", a, b).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "") : plain.call(this, enc, a, b);
};
export const Buffer = B;
