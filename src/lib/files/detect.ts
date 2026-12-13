/**
 * Works out what an uploaded file really is from its first bytes, not from
 * the name or the type the browser reports, so a renamed script or web page
 * can't be uploaded as a "PDF". Pure, so it is tested without a server.
 */
export const MATERIAL_TYPES = {
  "application/pdf": { label: "PDF", ext: ["pdf"], inline: true },
  "image/png": { label: "PNG image", ext: ["png"], inline: true },
  "image/jpeg": { label: "JPEG image", ext: ["jpg", "jpeg"], inline: true },
  "image/webp": { label: "WebP image", ext: ["webp"], inline: true },
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": { label: "Word document", ext: ["docx"], inline: false },
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": { label: "PowerPoint", ext: ["pptx"], inline: false },
} as const;

export type MaterialMime = keyof typeof MATERIAL_TYPES;
export const MAX_MATERIAL_BYTES = 10 * 1024 * 1024;
export const MATERIAL_ACCEPT = Object.values(MATERIAL_TYPES).flatMap((t) => t.ext.map((e) => `.${e}`)).join(",");

function startsWith(bytes: Uint8Array, sig: number[], offset = 0): boolean {
  if (bytes.length < offset + sig.length) return false;
  return sig.every((b, i) => bytes[offset + i] === b);
}

function ascii(s: string): number[] {
  return [...s].map((c) => c.charCodeAt(0));
}

/** True when the bytes contain the given ASCII text (used for entry names inside a ZIP). */
function contains(bytes: Uint8Array, text: string): boolean {
  const needle = ascii(text);
  outer: for (let i = 0; i <= bytes.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) if (bytes[i + j] !== needle[j]) continue outer;
    return true;
  }
  return false;
}

export function extensionOf(fileName: string): string {
  const m = /\.([a-z0-9]{1,8})$/i.exec(fileName.trim());
  return m ? m[1].toLowerCase() : "";
}

/** The file's real type, or null if it isn't one NurseAcademy accepts. */
export function detectMaterialType(bytes: Uint8Array, fileName: string): MaterialMime | null {
  const ext = extensionOf(fileName);
  let mime: MaterialMime | null = null;
  if (startsWith(bytes, ascii("%PDF-"))) mime = "application/pdf";
  else if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) mime = "image/png";
  else if (startsWith(bytes, [0xff, 0xd8, 0xff])) mime = "image/jpeg";
  else if (startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8)) mime = "image/webp";
  else if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) {
    if (contains(bytes, "[Content_Types].xml")) {
      if (ext === "docx" && contains(bytes, "word/")) mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      else if (ext === "pptx" && contains(bytes, "ppt/")) mime = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
    }
  }
  if (!mime) return null;
  // The name must agree with the content, so a downloaded file opens in the right program.
  return (MATERIAL_TYPES[mime].ext as readonly string[]).includes(ext) ? mime : null;
}

/** A file name that is safe to store and to send back in a download header. */
export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const cleaned = base
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f"<>:|?*]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "");
  if (!cleaned) return "file";
  if (cleaned.length <= 200) return cleaned;
  const ext = extensionOf(cleaned);
  return `${cleaned.slice(0, 190 - ext.length)}${ext ? `.${ext}` : ""}`;
}
