import crypto from "node:crypto";

export function randomId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(4).toString("hex")}`;
}
