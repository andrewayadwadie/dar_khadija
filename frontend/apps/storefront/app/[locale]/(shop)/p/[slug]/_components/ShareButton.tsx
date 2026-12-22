"use client";

import type { Locale } from "@dar-khadija/i18n";
import { Button, Popover } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

export function ShareButton({
  name,
  canonicalUrl,
  locale,
}: {
  name: string;
  canonicalUrl: string;
  locale: Locale;
}) {
  const t = useTranslations("storefront.product.share");
  const anchor = useRef<HTMLDivElement>(null);
  const [fallbackUrl, setFallbackUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  async function share() {
    const url = new URL(canonicalUrl, window.location.origin).href;
    setCopied(false);
    setCopyFailed(false);
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: name, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    setFallbackUrl(url);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(fallbackUrl);
      setFallbackUrl("");
      setCopied(true);
    } catch {
      setCopyFailed(true);
    }
  }

  return (
    <div ref={anchor} className="grid justify-items-start gap-2">
      <Button
        variant="link"
        aria-haspopup="dialog"
        aria-expanded={!!fallbackUrl}
        onClick={() => void share()}
      >
        {t("button")}
      </Button>
      <Popover
        anchor={anchor}
        open={!!fallbackUrl}
        onClose={() => setFallbackUrl("")}
        label={t("button")}
        locale={locale}
      >
        <div className="grid max-w-drawer justify-items-start gap-3 p-4">
          <bdi dir="ltr" className="text-body-sm wrap-anywhere text-ink-muted">
            {fallbackUrl}
          </bdi>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(`${name} ${fallbackUrl}`)}`}
            className="text-accent-text underline underline-offset-4"
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("whatsApp")}
          </a>
          <Button variant="outline" size="sm" onClick={() => void copy()}>
            {t("copy")}
          </Button>
          {copyFailed && (
            <p role="alert" className="text-body-sm text-danger">
              {t("copyFailed")}
            </p>
          )}
        </div>
      </Popover>
      <span role="status" className={copied ? "text-body-sm text-ink-muted" : "sr-only"}>
        {copied ? t("copied") : ""}
      </span>
    </div>
  );
}
