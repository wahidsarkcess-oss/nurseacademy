"use client";

import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/** Score per topic in one attempt or across recent attempts. */
export function TopicScoreChart({ data }: { data: { topic: string; percentage: number; correct: number; total: number }[] }) {
  const height = Math.max(140, data.length * 36);
  return (
    <div
      style={{ height }}
      role="img"
      aria-label={`Score by topic: ${data.map((d) => `${d.topic} ${d.correct} of ${d.total}`).join(", ")}`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
          <XAxis type="number" domain={[0, 100]} tickFormatter={(v) => `${v}%`} tickLine={false} axisLine={false} fontSize={12} />
          <YAxis type="category" dataKey="topic" width={160} tickLine={false} axisLine={false} fontSize={12} />
          <Tooltip
            cursor={{ fill: "#f0f4fa" }}
            formatter={(v, _n, item) => [`${v}% (${item.payload.correct} of ${item.payload.total})`, "Score"]}
          />
          <Bar dataKey="percentage" radius={[0, 6, 6, 0]} maxBarSize={22}>
            {data.map((d) => (
              <Cell key={d.topic} fill={d.percentage < 60 ? "#f59e0b" : "#14b8a6"} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
