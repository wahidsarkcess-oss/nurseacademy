import sanitizeHtml from "sanitize-html";

/**
 * Cleans lesson HTML before it is stored and again before it is shown, so
 * content written in the admin editor cannot run scripts or load outside
 * resources. Only formatting a lesson needs is kept.
 */
const LESSON_IMAGE_SRC = /^\/materials\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function sanitizeLessonHtml(html: string): string {
  return addHeadingIds(sanitizeHtml(html, {
    allowedTags: [
      "h2", "h3", "h4", "p", "br", "hr", "ul", "ol", "li", "strong", "em", "b", "i", "u", "sub", "sup", "code",
      "blockquote", "table", "thead", "tbody", "tr", "th", "td", "caption", "a", "dl", "dt", "dd", "mark", "img",
    ],
    allowedAttributes: {
      h2: ["id"],
      h3: ["id"],
      h4: ["id"],
      a: ["href", "title", "rel", "target"],
      th: ["colspan", "rowspan", "scope"],
      td: ["colspan", "rowspan"],
      ol: ["start"],
      img: ["src", "alt"],
    },
    // Pictures may only come from this lesson platform's own file store, never another website.
    exclusiveFilter: (frame) => frame.tag === "img" && !LESSON_IMAGE_SRC.test(frame.attribs.src ?? ""),
    allowedSchemes: ["https"],
    allowedSchemesAppliedToAttributes: ["href"],
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attribs) => {
        const href = attribs.href ?? "";
        const base: Record<string, string> = { href };
        if (attribs.title) base.title = attribs.title;
        const external = href.startsWith("https://");
        return { tagName, attribs: external ? { ...base, rel: "noopener noreferrer", target: "_blank" } : base };
      },
    },
  }));
}

export function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&amp;/g, "&");
}

function slugify(text: string): string {
  return decodeEntities(text.replace(/<[^>]+>/g, ""))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "section";
}

/** Gives every h2 and h3 a unique id so the table of contents can link to it. */
function addHeadingIds(html: string): string {
  const used = new Set<string>();
  return html.replace(/<h([234])(\s+id="([^"]*)")?>([\s\S]*?)<\/h\1>/gi, (_all, level: string, _attr, id: string | undefined, inner: string) => {
    let base = id && /^[a-z0-9-]+$/.test(id) ? id : slugify(inner);
    if (used.has(base)) {
      let n = 2;
      while (used.has(`${base}-${n}`)) n++;
      base = `${base}-${n}`;
    }
    used.add(base);
    return `<h${level} id="${base}">${inner}</h${level}>`;
  });
}

export type TocEntry = { id: string; title: string; level: 2 | 3 };

/** Table of contents from h2 and h3 headings that have ids. */
export function tableOfContents(html: string): TocEntry[] {
  const out: TocEntry[] = [];
  const re = /<h([23])\s+id="([a-z0-9-]+)"[^>]*>([\s\S]*?)<\/h\1>/gi;
  for (const m of html.matchAll(re)) {
    out.push({ level: Number(m[1]) as 2 | 3, id: m[2], title: decodeEntities(m[3].replace(/<[^>]+>/g, "")).trim() });
  }
  return out;
}

/** Plain text for search indexing. */
export function htmlToText(html: string): string {
  return decodeEntities(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}
