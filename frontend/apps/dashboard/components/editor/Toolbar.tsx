"use client";

import { cx, Icon, type IconProps, useLocale } from "@dar-khadija/ui";
import { type Editor, useEditorState } from "@tiptap/react";
import { Bold, Image, Italic, Link, List, ListOrdered, Undo2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Fragment, type KeyboardEvent, useState } from "react";

interface ToolbarProps {
  editor: Editor;
  /** The id of the text. */
  controls: string;
  onLink: () => void;
  onPicture: () => void;
}

interface Action {
  name:
    | "heading2"
    | "heading3"
    | "bold"
    | "italic"
    | "bullets"
    | "numbers"
    | "link"
    | "picture"
    | "undo";
  icon?: IconProps["name"];
  run: () => void;
}

/** One stop for Tab. The arrow keys go from button to button, as in other toolbars. */
export function Toolbar({ editor, controls, onLink, onPicture }: ToolbarProps) {
  const t = useTranslations("dashboard.editor");
  const { dir } = useLocale();
  const [stop, setStop] = useState(0);
  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      heading2: editor.isActive("heading", { level: 2 }),
      heading3: editor.isActive("heading", { level: 3 }),
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      bullets: editor.isActive("bulletList"),
      numbers: editor.isActive("orderedList"),
      link: editor.isActive("link"),
      picture: editor.isActive("image"),
      canUndo: editor.can().undo(),
    }),
  });

  const groups: Action[][] = [
    [
      { name: "heading2", run: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
      { name: "heading3", run: () => editor.chain().focus().toggleHeading({ level: 3 }).run() },
    ],
    [
      { name: "bold", icon: Bold, run: () => editor.chain().focus().toggleBold().run() },
      { name: "italic", icon: Italic, run: () => editor.chain().focus().toggleItalic().run() },
      { name: "bullets", icon: List, run: () => editor.chain().focus().toggleBulletList().run() },
      {
        name: "numbers",
        icon: ListOrdered,
        run: () => editor.chain().focus().toggleOrderedList().run(),
      },
    ],
    [
      { name: "link", icon: Link, run: onLink },
      { name: "picture", icon: Image, run: onPicture },
      { name: "undo", icon: Undo2, run: () => editor.chain().focus().undo().run() },
    ],
  ];
  const actions = groups.flat();

  function moveWithKeys(event: KeyboardEvent<HTMLDivElement>) {
    const last = actions.length - 1;
    const [next, previous] =
      dir === "rtl" ? ["ArrowLeft", "ArrowRight"] : ["ArrowRight", "ArrowLeft"];
    const targets: Record<string, number> = {
      [next]: stop === last ? 0 : stop + 1,
      [previous]: stop === 0 ? last : stop - 1,
      Home: 0,
      End: last,
    };
    const target = targets[event.key];
    if (target === undefined) return;
    event.preventDefault();
    setStop(target);
    event.currentTarget.querySelectorAll("button")[target]?.focus();
  }

  return (
    <div
      role="toolbar"
      aria-label={t("toolbar")}
      aria-controls={controls}
      onKeyDown={moveWithKeys}
      className="flex flex-wrap items-center gap-1 rounded-t-[inherit] border-b border-line bg-surface-sunken p-1.5"
    >
      {groups.map((group, index) => (
        <Fragment key={index}>
          {index > 0 && <span aria-hidden className="mx-1.5 h-6 w-px bg-line" />}
          {group.map(({ name, icon, run }) => {
            const isOn = name !== "undo" && state[name];
            const isOff = name === "undo" && !state.canUndo;
            const short = icon ? null : t(name === "heading2" ? "heading2Short" : "heading3Short");
            // Who speaks to her computer says what she sees, so the name begins with it.
            const label = short ? `${short} ${t(name)}` : t(name);
            return (
              <button
                key={name}
                type="button"
                title={label}
                aria-label={label}
                aria-pressed={name === "undo" ? undefined : isOn}
                // Not disabled: a disabled button would drop the focus that is on it.
                aria-disabled={isOff || undefined}
                tabIndex={actions[stop]?.name === name ? 0 : -1}
                onFocus={() => setStop(actions.findIndex((action) => action.name === name))}
                // Or the press would take the selection away from the text.
                onMouseDown={(event) => event.preventDefault()}
                onClick={isOff ? undefined : run}
                className={cx(
                  "grid size-11 place-items-center rounded-sm text-label font-semibold transition-colors",
                  isOn ? "bg-accent-soft text-accent-text" : "text-ink hover:bg-surface-raised",
                  isOff && "cursor-not-allowed! opacity-45",
                )}
              >
                {icon ? <Icon name={icon} /> : short}
              </button>
            );
          })}
        </Fragment>
      ))}
    </div>
  );
}
