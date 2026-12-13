import { createHash } from "node:crypto";

/** Stable UUID from a name, so seeding is repeatable and safe to re-run. */
export function seedId(name: string): string {
  const h = createHash("sha1").update(`nurseacademy:${name}`).digest("hex");
  // Format as an RFC 4122 version 5 style UUID.
  const variant = ((parseInt(h.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, "0");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(18, 20)}-${h.slice(20, 32)}`;
}
