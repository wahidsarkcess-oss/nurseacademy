import { KeyRound, Mail, Settings, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { NotificationPrefsForm } from "@/components/profile/notification-prefs-form";
import { PasswordForm } from "@/components/profile/password-form";
import { ProfileForm } from "@/components/profile/profile-form";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";

export const metadata: Metadata = { title: "Profile and settings" };

const roleLabel = { student: "Student", educator: "Educator", admin: "Administrator" } as const;
const planLabel = { free: "Free plan", pro: "Student Pro", institution: "Institution plan" } as const;

export default async function ProfilePage() {
  const user = await requireUser();
  const rows = await asCurrentUser((sql) =>
    sql.query<{ id: string; title: string; is_sample: boolean; level_id: string | null; level_title: string | null }>(
      `select p.id, p.name as title, p.is_sample, l.id as level_id, l.name as level_title
       from public.programmes p left join public.academic_levels l on l.programme_id = p.id
       order by p.sort_order, p.name, l.ordinal`,
    ),
  );
  const programmes = new Map<string, { id: string; title: string; isSample: boolean; levels: { id: string; title: string }[] }>();
  for (const r of rows) {
    const p = programmes.get(r.id) ?? { id: r.id, title: r.title, isSample: r.is_sample, levels: [] };
    if (r.level_id && r.level_title) p.levels.push({ id: r.level_id, title: r.level_title });
    programmes.set(r.id, p);
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Profile and settings" description="Your details are visible only to you, your educators and administrators." />
      <Card>
        <CardBody className="flex flex-wrap items-center gap-4">
          <Avatar name={user.fullName} className="size-14 text-lg" />
          <div className="min-w-0 flex-1">
            <p className="text-lg font-semibold text-navy-900">{user.fullName}</p>
            <p className="flex items-center gap-1.5 text-sm text-slate-500">
              <Mail className="size-4" aria-hidden /> {user.email}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge tone="navy">{roleLabel[user.role]}</Badge>
            <Link href="/plans" title="Compare plans"><Badge tone="teal">{planLabel[user.plan]}</Badge></Link>
            {user.isDemo ? <Badge tone="amber">Demo account</Badge> : null}
          </div>
        </CardBody>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Your details" icon={<UserRound className="size-5" />} />
          <CardBody>
            <ProfileForm
              programmes={[...programmes.values()]}
              defaults={{
                fullName: user.fullName,
                institutionName: user.institutionName,
                bio: user.bio,
                programmeId: user.programmeId ?? "",
                academicLevelId: user.academicLevelId ?? "",
                dailyGoalMinutes: user.dailyGoalMinutes,
              }}
            />
          </CardBody>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Notifications" description="Choose what NurseAcademy tells you about." icon={<Settings className="size-5" />} />
            <CardBody>
              <NotificationPrefsForm initial={user.notificationPrefs} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Password" icon={<KeyRound className="size-5" />} />
            <CardBody>
              <PasswordForm />
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
