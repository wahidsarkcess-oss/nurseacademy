import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { asCurrentUser, getCurrentUser } from "@/server/auth/current-user";
import { listNotes, notesToMarkdown } from "@/server/services/notes";

/** Downloads the signed-in student's own notes as a Markdown file. */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || !user.emailVerified) return NextResponse.json({ error: "Sign in to export your notes." }, { status: 401 });
  const subject = z.uuid().safeParse(request.nextUrl.searchParams.get("subject"));
  const query = (request.nextUrl.searchParams.get("q") ?? "").slice(0, 200);
  const notes = await asCurrentUser((sql) =>
    listNotes(sql, user.id, { query, subjectId: subject.success ? subject.data : null, limit: 1000 }),
  );
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(notesToMarkdown(notes), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="nurseacademy-notes-${date}.md"`,
      "Cache-Control": "private, no-store",
    },
  });
}
