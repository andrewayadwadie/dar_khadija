"use client";

import type { Locale } from "@dar-khadija/i18n";
import {
  Button,
  Icon,
  IconButton,
  type Suggestion,
  suggestionElementId,
  type SuggestionGroup,
  SuggestionsList,
  useDialog,
  useLocale,
} from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { type FormEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { MAX_TEXT } from "@/lib/listing-params";
import { StoredImage } from "../StoredImage";
import { logSearch, useLogSearch } from "./useLogSearch";
import { type SearchSuggestions, searchText, useSearchSuggest } from "./useSearchSuggest";

export interface SearchOverlayProps {
  open: boolean;
  onClose: () => void;
  locale: Locale;
  /** The results page, without a query. */
  searchHref: string;
  /** What she already typed in the header's field. */
  initialText?: string;
  /** Counts the openings: each starts with a clean field, and only the first animates its rows. */
  visit: number;
}

/** An empty answer is a finding once she has stopped here, not while she is still choosing letters. */
const GAVE_UP_MS = 2000;

/** The team's popular searches show while there are no products: before she types, and when nothing is found. */
function groupsOf(
  { products, categories, popular }: SearchSuggestions,
  locale: Locale,
  searchHref: string,
  t: ReturnType<typeof useTranslations<"storefront.search">>,
): SuggestionGroup[] {
  return [
    {
      id: "products",
      label: t("products"),
      items: products.map((product) => ({
        id: `product-${product.id}`,
        label: product.name,
        href: `/${locale}/p/${product.slug}`,
        // Null draws the hanger. The name is beside it, so the picture says nothing more.
        image: product.image && (
          <StoredImage src={product.image.url} alt="" fill sizes="48px" className="object-cover" />
        ),
        price: product.price,
        compareAt: product.compareAtPrice ?? undefined,
      })),
    },
    {
      id: "popular",
      label: t("popular"),
      icon: "search",
      items: (products.length ? [] : popular).map((text) => ({
        id: `popular-${text}`,
        label: text,
        href: `${searchHref}?${new URLSearchParams({ q: text })}`,
      })),
    },
    {
      id: "categories",
      label: t("categories"),
      icon: "hanger",
      items: categories.map((category) => ({
        id: `category-${category.slug}`,
        label: category.name,
        href: `/${locale}/c/${category.slug}`,
      })),
    },
  ];
}

/**
 * Search over the page (008 US1): the whole screen on phones, a panel under the header from `md` up. A
 * native modal dialog, so the browser keeps the focus inside, closes it with Escape and gives focus back.
 */
export function SearchOverlay({ open, onClose, visit, ...panel }: SearchOverlayProps) {
  const t = useTranslations("storefront.search");
  const dialog = useDialog(open, onClose);
  const { ref } = dialog;

  useEffect(() => {
    if (!open) return;
    // The announcement bar scrolls away above the header, so its place is only known now.
    const header = document.querySelector("header[data-scroll]")?.getBoundingClientRect();
    ref.current?.style.setProperty("--below-header", `${Math.max(0, header?.bottom ?? 0)}px`);
  }, [open, ref]);

  return (
    <dialog
      {...dialog}
      aria-label={t("label")}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-surface-raised text-ink opacity-0 shadow-xl transition-[opacity,translate,display,overlay] transition-discrete duration-drawer ease-out open:opacity-100 motion-safe:-translate-y-2 motion-safe:open:translate-y-0 starting:open:opacity-0 motion-safe:starting:open:-translate-y-2 md:mx-auto md:mt-(--below-header) md:h-fit md:max-w-narrow md:rounded-b-lg"
    >
      <SearchPanel key={visit} {...panel} first={visit === 1} onClose={onClose} />
    </dialog>
  );
}

function SearchPanel({
  onClose,
  locale,
  searchHref,
  initialText = "",
  first,
}: Pick<SearchOverlayProps, "onClose" | "locale" | "searchHref" | "initialText"> & {
  first: boolean;
}) {
  const t = useTranslations("storefront.search");
  const { t: ui, num } = useLocale(locale);
  const router = useRouter();
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(initialText);
  const [activeId, setActiveId] = useState<string | null>(null);
  const { data, settled, text: asked, failed } = useSearchSuggest(text, locale);

  const groups = data && !failed ? groupsOf(data, locale, searchHref, t) : [];
  const rows = groups.flatMap((group) => group.items);
  // The row may have left with a newer answer.
  const active = rows.find((row) => row.id === activeId) ?? null;
  const nothing = settled && !failed && asked !== "" && data?.products.length === 0;

  useLogSearch(asked, locale, { active: nothing, after: GAVE_UP_MS });

  function change(next: string) {
    setText(next);
    setActiveId(null);
  }

  function search(event: FormEvent) {
    event.preventDefault();
    const query = text.trim().slice(0, MAX_TEXT);
    if (!query) return;
    router.push(`${searchHref}?${new URLSearchParams({ q: query })}`);
    onClose();
  }

  function keys(event: KeyboardEvent) {
    // Enter and arrows that belong to an input method still choosing letters.
    if (event.nativeEvent.isComposing || !rows.length) return;
    if (event.key === "Enter" && active) {
      event.preventDefault();
      document.getElementById(suggestionElementId(listId, active.id))?.click();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const step = event.key === "ArrowDown" ? 1 : -1;
    const from = active ? rows.indexOf(active) : step === 1 ? -1 : rows.length;
    const next = rows[(from + step + rows.length) % rows.length];
    if (!next) return;
    setActiveId(next.id);
    document
      .getElementById(suggestionElementId(listId, next.id))
      ?.scrollIntoView?.({ block: "nearest" });
  }

  /** What she typed led somewhere. A new tab keeps the overlay as it is. */
  function select(_: Suggestion, event: { metaKey: boolean; ctrlKey: boolean; shiftKey: boolean }) {
    logSearch(asked, locale);
    if (!event.metaKey && !event.ctrlKey && !event.shiftKey) onClose();
  }

  return (
    <div className="flex h-full max-h-dvh flex-col md:h-auto md:max-h-[calc(100dvh-var(--below-header)-1rem)]">
      <form
        role="search"
        action={searchHref}
        onSubmit={search}
        className="flex flex-none items-center gap-2 border-b border-line p-3 md:p-4"
      >
        <div className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-pill bg-surface-sunken px-4 text-ink-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus">
          <Icon name="search" size={18} />
          <input
            ref={input}
            // Not type="search": there Escape first empties the field, and only then closes.
            type="text"
            name="q"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            maxLength={MAX_TEXT}
            role="combobox"
            aria-label={ui("search")}
            aria-autocomplete="list"
            aria-expanded={rows.length > 0}
            aria-controls={rows.length > 0 ? listId : undefined}
            aria-activedescendant={active ? suggestionElementId(listId, active.id) : undefined}
            placeholder={ui("searchPlaceholder")}
            value={text}
            onChange={(event) => change(event.target.value)}
            onKeyDown={keys}
            className="min-w-0 flex-1 bg-transparent text-body text-ink text-ellipsis outline-none placeholder:text-ink-subtle"
          />
        </div>
        <IconButton icon="close" label={ui("close")} onClick={onClose} />
      </form>
      <div className="grid content-start gap-4 overflow-y-auto overscroll-contain p-3 md:p-4">
        {data?.didYouMean && !failed && (
          <p className="px-2">
            {t("didYouMean")}{" "}
            <button
              type="button"
              onClick={() => {
                change(data.didYouMean ?? "");
                input.current?.focus();
              }}
              className="min-h-6 font-semibold text-accent-text underline underline-offset-4"
            >
              {data.didYouMean}
            </button>
          </p>
        )}
        {failed ? (
          <p className="px-2 py-4 text-ink-muted">{t("failed")}</p>
        ) : (
          <SuggestionsList
            id={listId}
            label={t("suggestions")}
            groups={groups}
            activeId={active?.id}
            onSelect={select}
            loading={!data}
            entering={first && text === initialText}
            locale={locale}
            empty={
              nothing && (
                <div className="grid gap-1 px-2 py-2">
                  <p className="font-semibold wrap-anywhere">{t("none", { text: asked })}</p>
                  <p className="text-body-sm text-ink-muted">{t("noneLead")}</p>
                </div>
              )
            }
          />
        )}
        {searchText(text) !== "" && !nothing && (
          <Button
            variant="outline"
            href={`${searchHref}?${new URLSearchParams({ q: searchText(text) })}`}
            prefetch={false}
            onClick={onClose}
            className="justify-self-center"
          >
            {t("all")}
          </Button>
        )}
      </div>
      <p role="status" className="sr-only">
        {!settled
          ? ""
          : failed
            ? t("failed")
            : nothing
              ? t("none", { text: asked })
              : asked && t("count", { count: rows.length, shown: num(rows.length) })}
      </p>
    </div>
  );
}
