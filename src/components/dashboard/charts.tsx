"use client";

import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const NAVY = "#233660";
const TEAL = "#14b8a6";

function weekday(day: string) {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}

export function WeeklyActivityChart({ data }: { data: { day: string; minutes: number }[] }) {
  return (
    <div className="h-56" role="img" aria-label={`Minutes studied over the last 7 days: ${data.map((d) => `${weekday(d.day)} ${d.minutes}`).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
          <XAxis dataKey="day" tickFormatter={weekday} tickLine={false} axisLine={false} fontSize={12} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
          <Tooltip
            cursor={{ fill: "#f0f4fa" }}
            labelFormatter={(d) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`))}
            formatter={(v) => [`${v} min`, "Studied"]}
          />
          <Bar dataKey="minutes" fill={TEAL} radius={[6, 6, 0, 0]} maxBarSize={36} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SubjectProgressChart({ data }: { data: { title: string; progress: number }[] }) {
  const height = Math.max(160, data.length * 40);
  return (
    <div style={{ height }} role="img" aria-label={`Progress by subject: ${data.map((d) => `${d.title} ${d.progress}%`).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
          <XAxis type="number" domain={[0, 100]} tickFormatter={(v) => `${v}%`} tickLine={false} axisLine={false} fontSize={12} />
          <YAxis type="category" dataKey="title" width={150} tickLine={false} axisLine={false} fontSize={12} />
          <Tooltip cursor={{ fill: "#f0f4fa" }} formatter={(v) => [`${v}%`, "Lessons completed"]} />
          <Bar dataKey="progress" fill={NAVY} radius={[0, 6, 6, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ExamTrendChart({ data }: { data: { label: string; percentage: number }[] }) {
  return (
    <div className="h-48" role="img" aria-label={`Practice exam scores, oldest first: ${data.map((d) => `${d.percentage}%`).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
          <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tickLine={false} axisLine={false} fontSize={12} />
          <Tooltip formatter={(v) => [`${v}%`, "Score"]} />
          <Line type="monotone" dataKey="percentage" stroke={TEAL} strokeWidth={2.5} dot={{ r: 4 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
