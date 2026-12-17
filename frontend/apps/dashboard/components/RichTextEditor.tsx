"use client";

import { cx, Icon } from "@dar-khadija/ui";
import { EditorContent, useEditor } from "@tiptap/react";
import { type Ref, useEffect, useEffectEvent, useId, useImperativeHandle, useRef } from "react";
import { useDialogState } from "@/lib/use-dialog-state";
import { LinkDialog, PictureDialog } from "./editor/EditorDialogs";
import {
  cleanPasted,
  contentOf,
  extensions,
  picturesIn,
  type RichText,
  textOf,
} from "./editor/rich-text";
import { Toolbar } from "./editor/Toolbar";

export interface RichTextEditorProps {
  label: string;
  hint?: string;
  /** Replaces the hint. */
  error?: string;
  /** The language of the content, which decides its direction. The dashboard's may be another. */
  lang: "ar" | "en";
  value: RichText;
  onChange: (value: RichText) => void;
  ref?: Ref<{ focus: () => void }>;
  /** The text can be read and copied, not changed, and there is no toolbar. */
  readOnly?: boolean;
}

/** The look of the storefront's text, as far as it helps while writing. */
const look = cx(
  "min-h-60 px-5 py-6 text-body-lg text-ink outline-none wrap-anywhere lg:px-8",
  "[&>*+*]:mt-4 [&_h2]:font-display [&_h2]:text-heading-2 [&_h2]:text-ink-heading",
  "[&_h3]:font-display [&_h3]:text-heading-3 [&_h3]:text-ink-heading",
  "[&_ul]:list-disc [&_ul]:ps-6 [&_ol]:list-decimal [&_ol]:ps-6 [&_li+li]:mt-1",
  "[&_a]:text-accent-text [&_a]:underline [&_a]:underline-offset-4",
  "[&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-md [&_img.ProseMirror-selectednode]:outline-2 [&_img.ProseMirror-selectednode]:outline-offset-2 [&_img.ProseMirror-selectednode]:outline-focus",
);

/** Headings, lists, emphasis, links and pictures, and nothing else: the API removes the rest. */
export function RichTextEditor({
  label,
  hint,
  error,
  lang,
  value,
  onChange,
  ref,
  readOnly = false,
}: RichTextEditorProps) {
  const id = useId();
  const link = useDialogState<true>();
  const picture = useDialogState<true>();
  /** What the editor holds, to tell a newer copy from outside from her own typing. */
  const held = useRef(value);
  /** Pictures that have been in this text, which may be cut and pasted. */
  const known = useRef(new Set<string>());

  /** Asked for before the editor was there. */
  const wantsFocus = useRef(false);

  const editor = useEditor({
    extensions,
    content: contentOf(value),
    editable: !readOnly,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        id,
        lang,
        dir: lang === "ar" ? "rtl" : "ltr",
        role: "textbox",
        "aria-multiline": "true",
        ...(readOnly && { "aria-readonly": "true" }),
        "aria-labelledby": `${id}-label`,
        ...((error || hint) && { "aria-describedby": `${id}-message` }),
        ...(error && { "aria-invalid": "true" }),
        class: look,
      },
      transformPastedHTML: (html) => cleanPasted(html, (src) => known.current.has(src)),
    },
    onCreate({ editor }) {
      picturesIn(editor).forEach((src) => known.current.add(src));
      if (wantsFocus.current) editor.commands.focus();
    },
    onUpdate({ editor }) {
      picturesIn(editor).forEach((src) => known.current.add(src));
      held.current = textOf(editor);
      onChange(held.current);
    },
  });

  const follow = useEffectEvent(() => {
    if (!editor || (value.html === held.current.html && value.json === held.current.json)) return;
    // After saving, the API's HTML may be spelled differently. The text is the same, and so is the cursor.
    const isSame = value.json !== "" && value.json === held.current.json;
    held.current = value;
    if (isSame) return;
    editor.commands.setContent(contentOf(value), { emitUpdate: false });
    picturesIn(editor).forEach((src) => known.current.add(src));
  });
  useEffect(() => follow(), [editor, value]);

  useImperativeHandle(
    ref,
    () => ({
      focus() {
        if (editor) editor.commands.focus();
        else wantsFocus.current = true;
      },
    }),
    [editor],
  );

  return (
    <div className="grid grid-cols-1 gap-1.5">
      <label
        id={`${id}-label`}
        onClick={() => editor?.commands.focus()}
        className="text-label text-ink"
      >
        {label}
      </label>
      <div
        className={cx(
          "min-h-75 rounded-md border-[1.5px] bg-surface-raised shadow-xs has-[.ProseMirror:focus-visible]:outline-2 has-[.ProseMirror:focus-visible]:outline-offset-1 has-[.ProseMirror:focus-visible]:outline-focus",
          error ? "border-danger" : "border-line-strong",
        )}
      >
        {editor && (
          <>
            {!readOnly && (
              <Toolbar
                editor={editor}
                controls={id}
                onLink={() => link.show(true)}
                onPicture={() => picture.show(true)}
              />
            )}
            <EditorContent editor={editor} />
          </>
        )}
      </div>
      {(error || hint) && (
        <p
          id={`${id}-message`}
          className={cx(
            "flex items-center gap-1 text-body-sm",
            error ? "text-danger" : "text-ink-muted",
          )}
        >
          {error && <Icon name="alert" size={16} />}
          {error || hint}
        </p>
      )}
      {editor && link.subject && (
        <LinkDialog key={`link-${link.visit}`} editor={editor} dialog={link} lang={lang} />
      )}
      {editor && picture.subject && (
        <PictureDialog
          key={`picture-${picture.visit}`}
          editor={editor}
          dialog={picture}
          lang={lang}
        />
      )}
    </div>
  );
}
