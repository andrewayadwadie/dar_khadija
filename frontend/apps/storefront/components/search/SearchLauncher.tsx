"use client";

import type { Locale } from "@dar-khadija/i18n";
import { Header, type HeaderProps } from "@dar-khadija/ui";
import {
  type ComponentType,
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import type { SearchOverlayProps } from "./SearchOverlay";

const typing = "input, textarea, select, [contenteditable]:not([contenteditable='false'])";

/** "/", also where the Arabic keyboard has ظ on that key. */
const isSlash = (event: KeyboardEvent) =>
  !event.ctrlKey &&
  !event.metaKey &&
  !event.altKey &&
  (event.key === "/" || (event.code === "Slash" && event.key === "ظ"));

/**
 * The header, and the search overlay that it or `/` opens. Its code is loaded on first use, so pages do not
 * pay for it. Until then, and without JavaScript, the header's link and form lead to the results page.
 */
export function SearchLauncher({ locale, ...props }: HeaderProps & { locale: Locale }) {
  const { searchHref } = props;
  const [Overlay, setOverlay] = useState<ComponentType<SearchOverlayProps>>();
  const [open, setOpen] = useState(false);
  const [visit, setVisit] = useState(0);
  const [initialText, setInitialText] = useState("");

  /** Each letter typed while the code loads asks again; one opening takes them all. */
  const opening = useRef(false);

  const openSearch = useCallback(
    (field?: HTMLInputElement) => {
      if (opening.current) return;
      opening.current = true;
      import("./SearchOverlay").then(
        (loaded) => {
          opening.current = false;
          // Only now: she may have typed on while it loaded. It moves to the overlay's own field.
          setInitialText(field?.value ?? "");
          if (field) field.value = "";
          setOverlay(() => loaded.SearchOverlay);
          setVisit((count) => count + 1);
          setOpen(true);
        },
        () => {
          opening.current = false;
          // The connection dropped: her text stays in the header's form, which needs no more code.
          if (!field) window.location.assign(searchHref);
        },
      );
    },
    [searchHref],
  );

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (!isSlash(event) || event.defaultPrevented) return;
    if (event.target instanceof Element && event.target.closest(typing)) return;
    // Another window over the page, such as the filters or this one, keeps its keys.
    if (document.querySelector("dialog[open], [aria-modal='true']")) return;
    event.preventDefault();
    openSearch();
  });

  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event);
    document.addEventListener("keydown", listen);
    return () => document.removeEventListener("keydown", listen);
  }, []);

  return (
    <>
      <Header {...props} locale={locale} onSearch={openSearch} />
      {Overlay && (
        <Overlay
          open={open}
          onClose={() => setOpen(false)}
          locale={locale}
          searchHref={searchHref}
          initialText={initialText}
          visit={visit}
        />
      )}
    </>
  );
}
