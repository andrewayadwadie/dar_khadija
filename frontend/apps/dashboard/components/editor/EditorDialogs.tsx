"use client";

import { Button, Modal, TextField } from "@dar-khadija/ui";
import type { Editor } from "@tiptap/react";
import { useTranslations } from "next-intl";
import { type KeyboardEvent, type ReactNode, useState } from "react";
import { ImageField } from "@/components/ImageField";
import type { OpenDialog } from "@/lib/use-dialog-state";
import { isLinkAddress } from "./rich-text";

interface EditorDialogProps {
  editor: Editor;
  dialog: OpenDialog;
  /** The language of the text, which is also that of the words she types here. */
  lang: "ar" | "en";
}

/**
 * The editor is inside the form of the page, and forms cannot be nested. So Enter is caught here, or it
 * would send the page.
 */
function Fields({ onEnter, children }: { onEnter: () => void; children: ReactNode }) {
  function send(event: KeyboardEvent) {
    if (event.key !== "Enter" || !(event.target instanceof HTMLInputElement)) return;
    event.preventDefault();
    if (event.target.type !== "file") onEnter();
  }
  return (
    <div className="grid gap-5" onKeyDown={send}>
      {children}
    </div>
  );
}

/** Closes first: the browser gives the focus back to the toolbar, and then the text takes it. */
function finish(editor: Editor, dialog: OpenDialog) {
  dialog.close();
  setTimeout(() => {
    if (!editor.isDestroyed) editor.commands.focus();
  });
}

export function LinkDialog(props: EditorDialogProps) {
  const t = useTranslations("dashboard.editor");
  return (
    <Modal open={props.dialog.open} onClose={props.dialog.close} title={t("linkTitle")}>
      <LinkFields {...props} />
    </Modal>
  );
}

function LinkFields({ editor, dialog, lang }: EditorDialogProps) {
  const t = useTranslations("dashboard.editor");
  const [old] = useState(() => String(editor.getAttributes("link").href ?? ""));
  const [needsText] = useState(() => !old && editor.state.selection.empty);
  const [url, setUrl] = useState(old);
  const [text, setText] = useState("");
  const [tried, setTried] = useState(false);
  const badUrl = !isLinkAddress(url);
  const badText = needsText && !text.trim();

  function save() {
    setTried(true);
    if (badUrl || badText) return;

    const href = url.trim();
    if (needsText) {
      const marks = [{ type: "link", attrs: { href } }];
      editor.commands.insertContent({ type: "text", text: text.trim(), marks });
    } else {
      editor.chain().extendMarkRange("link").setLink({ href }).run();
    }
    finish(editor, dialog);
  }

  function remove() {
    editor.chain().extendMarkRange("link").unsetLink().run();
    finish(editor, dialog);
  }

  return (
    <Fields onEnter={save}>
      {needsText && (
        <TextField
          label={t("linkText")}
          lang={lang}
          dir={lang === "ar" ? "rtl" : "ltr"}
          value={text}
          onChange={(event) => setText(event.target.value)}
          error={tried && badText ? t("linkTextNeeded") : undefined}
        />
      )}
      <TextField
        label={t("linkUrl")}
        type="url"
        value={url}
        onChange={(event) => setUrl(event.target.value)}
        hint={t("linkUrlHint")}
        error={tried && badUrl ? t("linkInvalid") : undefined}
      />
      <div className="flex flex-wrap gap-3">
        <Button onClick={save}>{t("linkSave")}</Button>
        {old && (
          <Button variant="ghost" iconStart="trash" onClick={remove}>
            {t("linkRemove")}
          </Button>
        )}
      </div>
    </Fields>
  );
}

export function PictureDialog(props: EditorDialogProps) {
  const t = useTranslations("dashboard.editor");
  return (
    <Modal open={props.dialog.open} onClose={props.dialog.close} title={t("pictureTitle")}>
      <PictureFields {...props} />
    </Modal>
  );
}

interface Picture {
  src: string | null;
  width: number | null;
  height: number | null;
}

/** A new picture, or the one that is selected. */
function PictureFields({ editor, dialog, lang }: EditorDialogProps) {
  const t = useTranslations("dashboard.editor");
  const [old] = useState(() => (editor.isActive("image") ? editor.getAttributes("image") : null));
  const [picture, setPicture] = useState<Picture>({
    src: old?.src ?? null,
    width: old?.width ?? null,
    height: old?.height ?? null,
  });
  const [alt, setAlt] = useState<string>(old?.alt ?? "");
  const [tried, setTried] = useState(false);

  function save() {
    setTried(true);
    if (!picture.src || !alt.trim()) return;

    const attrs = { ...picture, alt: alt.trim() };
    if (old) {
      editor.commands.updateAttributes("image", attrs);
    } else {
      // With a paragraph after it, so that she can go on writing.
      editor.commands.insertContent([{ type: "image", attrs }, { type: "paragraph" }]);
    }
    finish(editor, dialog);
  }

  return (
    <Fields onEnter={save}>
      <ImageField
        label={t("pictureFile")}
        value={picture.src}
        onChange={(src, size) =>
          setPicture({ src, width: size?.width ?? null, height: size?.height ?? null })
        }
        error={tried && !picture.src ? t("pictureNeeded") : undefined}
      />
      <TextField
        label={t("alt")}
        lang={lang}
        dir={lang === "ar" ? "rtl" : "ltr"}
        value={alt}
        onChange={(event) => setAlt(event.target.value)}
        hint={t("altHint")}
        error={tried && !alt.trim() ? t("altNeeded") : undefined}
      />
      <div className="flex flex-wrap gap-3">
        <Button onClick={save}>{t("pictureSave")}</Button>
      </div>
    </Fields>
  );
}
