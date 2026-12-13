import { describe, expect, it } from "vitest";
import { detectMaterialType, safeFileName } from "@/lib/files/detect";

const enc = (s: string) => new TextEncoder().encode(s);
const join = (...parts: (number[] | Uint8Array)[]) => new Uint8Array(parts.flatMap((p) => [...p]));

describe("detectMaterialType", () => {
  it("recognises allowed files by their content", () => {
    expect(detectMaterialType(enc("%PDF-1.7\n..."), "notes.pdf")).toBe("application/pdf");
    expect(detectMaterialType(join([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], [0, 0]), "chart.PNG")).toBe("image/png");
    expect(detectMaterialType(join([0xff, 0xd8, 0xff, 0xe0]), "photo.jpeg")).toBe("image/jpeg");
    expect(detectMaterialType(join(enc("RIFF"), [0, 0, 0, 0], enc("WEBPVP8 ")), "x.webp")).toBe("image/webp");
    const docx = join([0x50, 0x4b, 0x03, 0x04], enc("....[Content_Types].xml....word/document.xml"));
    expect(detectMaterialType(docx, "handout.docx")).toBe("application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    const pptx = join([0x50, 0x4b, 0x03, 0x04], enc("[Content_Types].xml ppt/presentation.xml"));
    expect(detectMaterialType(pptx, "slides.pptx")).toBe("application/vnd.openxmlformats-officedocument.presentationml.presentation");
  });

  it("refuses files whose name and content disagree, and other types", () => {
    expect(detectMaterialType(enc("<html><script>alert(1)</script>"), "notes.pdf")).toBeNull();
    expect(detectMaterialType(enc("%PDF-1.7"), "notes.html")).toBeNull();
    expect(detectMaterialType(join([0xff, 0xd8, 0xff]), "photo.png")).toBeNull();
    expect(detectMaterialType(join([0x50, 0x4b, 0x03, 0x04], enc("random zip")), "archive.docx")).toBeNull();
    expect(detectMaterialType(enc("<svg onload=alert(1)>"), "icon.svg")).toBeNull();
    expect(detectMaterialType(new Uint8Array(), "empty.pdf")).toBeNull();
  });
});

describe("safeFileName", () => {
  it("removes folders, control characters and quotes", () => {
    expect(safeFileName("../../etc/passwd")).toBe("passwd");
    expect(safeFileName('C:\\Users\\me\\"bad"\nname.pdf')).toBe("badname.pdf");
    expect(safeFileName("...hidden.pdf")).toBe("hidden.pdf");
    expect(safeFileName("   ")).toBe("file");
  });

  it("shortens long names but keeps the extension", () => {
    const name = safeFileName(`${"a".repeat(300)}.pdf`);
    expect(name.length).toBeLessThanOrEqual(200);
    expect(name.endsWith(".pdf")).toBe(true);
  });
});
