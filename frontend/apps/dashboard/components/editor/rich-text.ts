import Image from "@tiptap/extension-image";
import Link from "@tiptap/extension-link";
import type { Content, Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";

/** One text in one language. Both are empty when nothing is written. */
export interface RichText {
  /** What shoppers will see. The API cleans it again. */
  html: string;
  /** The same as the editor keeps it, so that nothing is lost between two edits. */
  json: string;
}

export const emptyText: RichText = { html: "", json: "" };

/** Like the API: a page of the store, or https, mailto and tel. The API drops every other address. */
export function isLinkAddress(typed: string) {
  const address = typed.trim();
  if (/[\s\\]/.test(address)) return false;
  return (
    /^\/(?!\/)/.test(address) ||
    /^mailto:[^@]+@[^@]+$/i.test(address) ||
    /^tel:\+?\d+$/i.test(address) ||
    (/^https:\/\/[^/]/i.test(address) && URL.canParse(address))
  );
}

/** Exactly what the API's cleaner lets through, so what she sees is what will be saved. */
export const extensions = [
  StarterKit.configure({
    heading: { levels: [2, 3] },
    blockquote: false,
    code: false,
    codeBlock: false,
    horizontalRule: false,
    strike: false,
    underline: false,
    link: false,
    // It would add a paragraph to what is only being looked at.
    trailingNode: false,
  }),
  Link.configure({
    openOnClick: false,
    autolink: false,
    isAllowedUri: (url) => isLinkAddress(url),
    HTMLAttributes: { target: null, rel: null, class: null },
  }),
  Image.extend({
    addAttributes() {
      return {
        src: { default: null },
        alt: { default: "" },
        // They keep the picture's place on the page before it has loaded.
        width: { default: null },
        height: { default: null },
      };
    },
  }),
];

/** The editor's own copy first. A text that was not written here has only HTML. */
export function contentOf({ html, json }: RichText): Content {
  try {
    if (json) return JSON.parse(json) as Content;
  } catch {
    // The HTML says the same.
  }
  return html;
}

export const textOf = (editor: Editor): RichText =>
  editor.isEmpty ? emptyText : { html: editor.getHTML(), json: JSON.stringify(editor.getJSON()) };

/** The page's title is its only h1, and there are two levels below it. */
const renamed: Record<string, string> = { H1: "h2", H4: "h3", H5: "h3", H6: "h3" };

/**
 * Prepares what is pasted, from Word for example. The editor itself already leaves out everything it does
 * not know; this keeps headings and drops pictures that are not stored here, which the API would refuse.
 */
export function cleanPasted(html: string, isOurs: (src: string) => boolean) {
  const page = new DOMParser().parseFromString(html, "text/html");
  for (const old of page.body.querySelectorAll("h1, h4, h5, h6")) {
    const heading = page.createElement(renamed[old.tagName] ?? "h3");
    heading.append(...old.childNodes);
    old.replaceWith(heading);
  }
  for (const picture of page.body.querySelectorAll("img")) {
    if (!isOurs(picture.getAttribute("src") ?? "")) picture.remove();
  }
  return page.body.innerHTML;
}

/** The addresses of the pictures in a text. */
export function picturesIn(editor: Editor) {
  const found: string[] = [];
  editor.state.doc.descendants((node) => {
    if (node.type.name === "image") found.push(String(node.attrs.src));
  });
  return found;
}
