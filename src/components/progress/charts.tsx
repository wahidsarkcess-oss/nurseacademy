"use client";

import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const NAVY = "#233660";
const TEAL = "#14b8a6";

function shortDate(day: string) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}
function longDate(day: string) {
  return new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}

/** One bar per day of the chosen range. */
export function DailyBarChart({
  data,
  unit,
  label,
  color = "teal",
}: {
  data: { day: string; value: number }[];
  unit: string;
  label: string;
  color?: "teal" | "navy";
}) {
  const total = data.reduce((a, d) => a + d.value, 0);
  let busiest: { day: string; value: number } | null = null;
  for (const d of data) if (d.value > (busiest?.value ?? 0)) busiest = d;
  return (
    <div
      className="h-56"
      role="img"
      aria-label={`${label}: ${total} ${unit} over ${data.length} days${busiest ? `, most on ${longDate(busiest.day)} (${busiest.value} ${unit})` : ""}`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
          <XAxis dataKey="day" tickFormatter={shortDate} tickLine={false} axisLine={false} fontSize={12} minTickGap={24} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
          <Tooltip cursor={{ fill: "#f0f4fa" }} labelFormatter={(d) => longDate(String(d))} formatter={(v) => [`${v} ${unit}`, label]} />
          <Bar dataKey="value" fill={color === "teal" ? TEAL : NAVY} radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Minutes per subject, longest first. */
export function MinutesBySubjectChart({ data }: { data: { title: string; minutes: number }[] }) {
  const height = Math.max(140, data.length * 36);
  return (
    <div style={{ height }} role="img" aria-label={`Study time by subject: ${data.map((d) => `${d.title} ${d.minutes} minutes`).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
          <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
          <YAxis type="category" dataKey="title" width={160} tickLine={false} axisLine={false} fontSize={12} />
          <Tooltip cursor={{ fill: "#f0f4fa" }} formatter={(v) => [`${v} min`, "Studied"]} />
          <Bar dataKey="minutes" fill={NAVY} radius={[0, 6, 6, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Practice exam scores in the order they were taken. */
export function ScoreTrendChart({ data }: { data: { label: string; date: string; percentage: number }[] }) {
  return (
    <div className="h-56" role="img" aria-label={`Practice exam scores, oldest first: ${data.map((d) => `${d.percentage}% on ${shortDate(d.date)}`).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
          <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tickLine={false} axisLine={false} fontSize={12} />
          <Tooltip
            labelFormatter={(_l, items) => {
              const p = items?.[0]?.payload as { label: string; date: string } | undefined;
              return p ? `Attempt ${p.label} on ${shortDate(p.date)}` : "";
            }}
            formatter={(v) => [`${v}%`, "Score"]}
          />
          <Line type="monotone" dataKey="percentage" stroke={TEAL} strokeWidth={2.5} dot={{ r: 4 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
