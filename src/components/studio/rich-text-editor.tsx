"use client";

import Image from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  Bold,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Table2,
  Underline,
  Undo2,
  Unlink,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/**
 * The lesson text editor. It offers only what the server's sanitiser keeps
 * (headings, lists, tables, links, quotes, lesson images), so what an author
 * sees is what students get. The server cleans the HTML again on save.
 */
export function RichTextEditor({
  id,
  labelledBy,
  value,
  onChange,
  invalid,
  onReady,
}: {
  id: string;
  labelledBy: string;
  value: string;
  onChange: (html: string) => void;
  invalid?: boolean;
  onReady?: (editor: Editor) => void;
}) {
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        strike: false,
        codeBlock: false,
        link: { openOnClick: false, autolink: true, protocols: ["https", "mailto"], defaultProtocol: "https" },
      }),
      TableKit.configure({ table: { resizable: false } }),
      Image.configure({ inline: false }),
    ],
    content: value,
    editorProps: {
      attributes: {
        id,
        role: "textbox",
        "aria-multiline": "true",
        "aria-labelledby": labelledBy,
        class: "prose-lesson min-h-80 px-4 py-3 focus:outline-none",
      },
    },
    onUpdate: ({ editor: e }) => onChange(e.isEmpty ? "" : e.getHTML()),
  });

  useEffect(() => {
    if (editor && onReady) onReady(editor);
  }, [editor, onReady]);

  return (
    <div className={cn("overflow-hidden rounded-lg border bg-white", invalid ? "border-red-500" : "border-slate-300 focus-within:border-teal-600")}>
      <Toolbar editor={editor} />
      {editor ? <EditorContent editor={editor} /> : <div className="min-h-80 px-4 py-3 text-sm text-slate-500">Loading the editor…</div>}
    </div>
  );
}

function Toolbar({ editor }: { editor: Editor | null }) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [href, setHref] = useState("");
  const [linkError, setLinkError] = useState("");
  if (!editor) return <div className="h-11 border-b border-slate-200 bg-slate-50" />;
  const chain = () => editor.chain().focus();
  const inTable = editor.isActive("table");

  function applyLink() {
    const url = href.trim();
    if (!url) {
      chain().extendMarkRange("link").unsetLink().run();
    } else if (!/^(https:\/\/|mailto:)/i.test(url)) {
      setLinkError("Links must start with https:// or mailto:");
      return;
    } else {
      chain().extendMarkRange("link").setLink({ href: url }).run();
    }
    setLinkOpen(false);
    setLinkError("");
  }

  return (
    <div className="border-b border-slate-200 bg-slate-50">
      <div role="toolbar" aria-label="Formatting" className="flex flex-wrap items-center gap-0.5 px-2 py-1.5">
        <Tool label="Heading" active={editor.isActive("heading", { level: 2 })} onClick={() => chain().toggleHeading({ level: 2 }).run()}><Heading2 /></Tool>
        <Tool label="Subheading" active={editor.isActive("heading", { level: 3 })} onClick={() => chain().toggleHeading({ level: 3 }).run()}><Heading3 /></Tool>
        <Sep />
        <Tool label="Bold" active={editor.isActive("bold")} onClick={() => chain().toggleBold().run()}><Bold /></Tool>
        <Tool label="Italic" active={editor.isActive("italic")} onClick={() => chain().toggleItalic().run()}><Italic /></Tool>
        <Tool label="Underline" active={editor.isActive("underline")} onClick={() => chain().toggleUnderline().run()}><Underline /></Tool>
        <Sep />
        <Tool label="Bulleted list" active={editor.isActive("bulletList")} onClick={() => chain().toggleBulletList().run()}><List /></Tool>
        <Tool label="Numbered list" active={editor.isActive("orderedList")} onClick={() => chain().toggleOrderedList().run()}><ListOrdered /></Tool>
        <Tool label="Quote" active={editor.isActive("blockquote")} onClick={() => chain().toggleBlockquote().run()}><Quote /></Tool>
        <Tool label="Divider" onClick={() => chain().setHorizontalRule().run()}><Minus /></Tool>
        <Sep />
        <Tool
          label="Link"
          active={editor.isActive("link") || linkOpen}
          onClick={() => {
            setHref((editor.getAttributes("link").href as string | undefined) ?? "");
            setLinkError("");
            setLinkOpen((v) => !v);
          }}
        >
          <Link2 />
        </Tool>
        <Tool label="Remove link" disabled={!editor.isActive("link")} onClick={() => chain().extendMarkRange("link").unsetLink().run()}><Unlink /></Tool>
        <Tool label="Insert table" disabled={inTable} onClick={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><Table2 /></Tool>
        <Sep />
        <Tool label="Undo" disabled={!editor.can().undo()} onClick={() => chain().undo().run()}><Undo2 /></Tool>
        <Tool label="Redo" disabled={!editor.can().redo()} onClick={() => chain().redo().run()}><Redo2 /></Tool>
      </div>
      {inTable ? (
        <div className="flex flex-wrap gap-1 border-t border-slate-200 px-2 py-1.5 text-xs">
          <span className="self-center pr-1 font-medium text-slate-600">Table:</span>
          <TextTool onClick={() => chain().addRowAfter().run()}>Add row</TextTool>
          <TextTool onClick={() => chain().deleteRow().run()}>Remove row</TextTool>
          <TextTool onClick={() => chain().addColumnAfter().run()}>Add column</TextTool>
          <TextTool onClick={() => chain().deleteColumn().run()}>Remove column</TextTool>
          <TextTool onClick={() => chain().deleteTable().run()}>Delete table</TextTool>
        </div>
      ) : null}
      {linkOpen ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 px-2 py-2">
          <label htmlFor="editor-link" className="text-xs font-medium text-slate-600">Link address</label>
          <input
            id="editor-link"
            className="min-w-60 flex-1 rounded-md border border-slate-300 px-2 py-1 text-sm"
            value={href}
            placeholder="https://"
            onChange={(e) => setHref(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyLink();
              }
            }}
          />
          <TextTool onClick={applyLink}>Apply</TextTool>
          <TextTool onClick={() => setLinkOpen(false)}>Cancel</TextTool>
          {linkError ? <span className="w-full text-xs text-red-700">{linkError}</span> : <span className="w-full text-xs text-slate-500">Select the words first. Leave empty and apply to remove a link.</span>}
        </div>
      ) : null}
    </div>
  );
}

function Tool({ label, active, disabled, onClick, children }: { label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active ?? undefined}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "inline-flex size-8 items-center justify-center rounded-md text-slate-700 hover:bg-slate-200 disabled:opacity-40 [&>svg]:size-4",
        active && "bg-teal-100 text-teal-900",
      )}
    >
      {children}
    </button>
  );
}

function TextTool({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onClick} className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100">
      {children}
    </button>
  );
}

function Sep() {
  return <span aria-hidden className="mx-1 h-5 w-px bg-slate-300" />;
}
