import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LessonEditor } from "@/components/studio/lesson-editor";
import { StatusBadge } from "@/components/studio/status-badge";
import { SampleBadge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/feedback";
import { asCurrentUser, requireRole } from "@/server/auth/current-user";
import { loadLessonForEdit } from "@/server/services/studio";
import { storageAvailable } from "@/server/storage";

export const metadata: Metadata = { title: "Edit lesson" };

export default async function EditLessonPage({ params }: PageProps<"/studio/lessons/[id]">) {
  const { id } = await params;
  const user = await requireRole("educator", "admin");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const lesson = await asCurrentUser((sql) => loadLessonForEdit(sql, id));
  if (!lesson) notFound();
  const { id: lessonId, subjectId, subjectTitle, subjectSlug, status, isSample, version, updatedAt: _u, modules, materials, ...fields } = lesson;
  void _u;

  return (
    <>
      <Link href={`/studio/subjects/${subjectId}`} className="text-sm text-teal-700 underline-offset-2 hover:underline">Back to {subjectTitle}</Link>
      <PageHeader
        title={lesson.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={status} />
            {isSample ? <SampleBadge /> : null}
            {status === "published" ? (
              <Link href={`/learn/${subjectSlug}/${lesson.slug}`} className="text-teal-700 underline-offset-2 hover:underline">Open as a student sees it</Link>
            ) : null}
          </span>
        }
      />
      <LessonEditor
        lessonId={lessonId}
        subjectId={subjectId}
        initial={fields}
        version={version}
        status={status}
        role={user.role as "educator" | "admin"}
        modules={modules}
        materials={materials}
        uploadsEnabled={storageAvailable()}
      />
    </>
  );
}
