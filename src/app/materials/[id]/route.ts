import { NextResponse } from "next/server";
import { z } from "zod";
import { MATERIAL_TYPES, type MaterialMime } from "@/lib/files/detect";
import { asCurrentUser, getCurrentUser } from "@/server/auth/current-user";
import { fileStore, storageAvailable } from "@/server/storage";
import { findMaterial } from "@/server/services/studio";

/**
 * Downloads a lesson file. The database decides who may have it (the same
 * rule as the lesson text), and the file is sent with headers that stop a
 * browser from running anything inside it.
 */
export async function GET(_request: Request, { params }: RouteContext<"/materials/[id]">) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user || !user.emailVerified) return NextResponse.json({ error: "Sign in to open lesson files." }, { status: 401 });
  if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: "File not found." }, { status: 404 });

  const material = await asCurrentUser((sql) => findMaterial(sql, id));
  if (!material || !storageAvailable()) return NextResponse.json({ error: "File not found." }, { status: 404 });
  const bytes = await fileStore().get(material.storage_key);
  if (!bytes) return NextResponse.json({ error: "This file is no longer available." }, { status: 404 });

  const type = MATERIAL_TYPES[material.mime_type as MaterialMime];
  const disposition = type?.inline ? "inline" : "attachment";
  const asciiName = material.file_name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": material.mime_type,
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": `${disposition}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(material.file_name)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
