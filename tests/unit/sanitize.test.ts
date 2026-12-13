import { describe, expect, it } from "vitest";
import { htmlToText, sanitizeLessonHtml, tableOfContents } from "@/server/content/sanitize";

describe("lesson HTML sanitiser", () => {
  it("removes scripts, event handlers and unsafe links", () => {
    const out = sanitizeLessonHtml(
      '<p onclick="alert(1)">Hi<script>alert(1)</script></p><a href="javascript:alert(1)">x</a><img src=x onerror=alert(1)><iframe src="https://evil.example"></iframe>',
    );
    expect(out).not.toMatch(/script|onclick|onerror|javascript:|<img|<iframe/i);
    expect(out).toContain("<p>Hi</p>");
  });

  it("keeps internal links and marks external links safe", () => {
    const out = sanitizeLessonHtml('<a href="/learn/anatomy" target="_top">in</a> <a href="https://example.org" rel="opener">out</a> <a href="//evil.example">pr</a>');
    expect(out).toContain('<a href="/learn/anatomy">in</a>');
    expect(out).toContain('href="https://example.org"');
    expect(out).toContain('rel="noopener noreferrer"');
    expect(out).not.toContain("opener\"");
    expect(out).not.toContain("//evil.example");
  });

  it("gives headings unique ids and builds a table of contents", () => {
    const out = sanitizeLessonHtml('<h2>Fluid &amp; electrolytes</h2><h3 id="bad id">Sodium</h3><h2>Fluid &amp; electrolytes</h2>');
    const toc = tableOfContents(out);
    expect(toc).toEqual([
      { level: 2, id: "fluid-electrolytes", title: "Fluid & electrolytes" },
      { level: 3, id: "sodium", title: "Sodium" },
      { level: 2, id: "fluid-electrolytes-2", title: "Fluid & electrolytes" },
    ]);
  });

  it("produces plain text for search", () => {
    expect(htmlToText("<p>Blood&nbsp;pressure &amp; pulse</p><ul><li>One</li></ul>")).toBe("Blood pressure & pulse One");
  });

  it("keeps pictures from the platform's own file store only", () => {
    const own = "/materials/0b5a3d4e-1c2f-4a6b-8d9e-0f1a2b3c4d5e";
    const out = sanitizeLessonHtml(
      `<p><img src="${own}" alt="Drug chart" onerror="x()"><img src="https://tracker.example/p.gif"><img src="javascript:alert(1)"><img src="/materials/../api"></p>`,
    );
    expect(out).toBe(`<p><img src="${own}" alt="Drug chart" /></p>`);
  });

  it("keeps what the lesson editor produces", () => {
    // The shapes the TipTap editor writes: tables with a column group and
    // paragraphs in cells, links with rel and target, an image block.
    const editorHtml =
      '<h2>Doses</h2><table style="min-width: 75px"><colgroup><col style="min-width: 25px"></colgroup><tbody>' +
      '<tr><th colspan="1" rowspan="1"><p>Drug</p></th></tr><tr><td colspan="1" rowspan="1"><p>Paracetamol</p></td></tr></tbody></table>' +
      '<p><a target="_blank" rel="noopener noreferrer nofollow" href="https://www.who.int">WHO</a> <u>note</u></p><hr>';
    const out = sanitizeLessonHtml(editorHtml);
    expect(out).toContain('<th colspan="1" rowspan="1"><p>Drug</p></th>');
    expect(out).toContain("<td colspan=\"1\" rowspan=\"1\"><p>Paracetamol</p></td>");
    expect(out).toContain('href="https://www.who.int"');
    expect(out).toContain("<u>note</u>");
    expect(out).toContain("<hr />");
    expect(out).not.toContain("style=");
    expect(out).not.toContain("colgroup");
  });
});
