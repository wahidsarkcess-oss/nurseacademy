/** Further reading. Only https links are made clickable. */
export function ReferenceList({ references }: { references: { title: string; publisher?: string; year?: number | string; url?: string }[] }) {
  return (
    <ul className="space-y-2 text-sm text-slate-700">
      {references.map((r, i) => {
        const safeUrl = r.url && /^https:\/\//i.test(r.url) ? r.url : null;
        return (
          <li key={`${r.title}-${i}`}>
            {safeUrl ? (
              <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="text-teal-700 hover:underline">
                {r.title}
              </a>
            ) : (
              <span className="font-medium">{r.title}</span>
            )}
            {r.publisher || r.year ? (
              <span className="text-slate-500">
                {" "}
                ({[r.publisher, r.year].filter(Boolean).join(", ")})
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
