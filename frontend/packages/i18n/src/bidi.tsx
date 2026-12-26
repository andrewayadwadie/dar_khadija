import { Fragment } from "react";
import { formatPhone } from "./formatters";

/** Starts and ends with a Latin letter or digit, so sentence punctuation stays outside. */
const latinRun = /[+#]?[A-Za-z0-9À-ɏ](?:[ -~À-ɏ]*[A-Za-z0-9À-ɏ%])?/g;

export function splitLatin(text: string) {
  const parts: { text: string; latin: boolean }[] = [];
  let end = 0;
  for (const match of text.matchAll(latinRun)) {
    if (match.index > end) parts.push({ text: text.slice(end, match.index), latin: false });
    parts.push({ text: match[0], latin: true });
    end = match.index + match[0].length;
  }
  if (end < text.length) parts.push({ text: text.slice(end), latin: false });
  return parts;
}

/** Arabic text that may hold Latin names, numbers or codes: keeps each of them in one piece. */
export function BidiText({ children }: { children: string }) {
  return splitLatin(children).map((part, index) =>
    part.latin ? (
      <bdi key={index} dir="ltr">
        {part.text}
      </bdi>
    ) : (
      <Fragment key={index}>{part.text}</Fragment>
    ),
  );
}

/** A phone number from the API (E.164), always left-to-right. */
export function Phone({ children }: { children: string }) {
  return <bdi dir="ltr">{formatPhone(children)}</bdi>;
}

/**
 * A name inside a text that can only be a string, such as the title of a dialog. Whatever direction it
 * has or asks for ends with it. Where elements are possible, use <bdi>.
 */
export const isolate = (name: string) => `\u2068${name}\u2069`;
