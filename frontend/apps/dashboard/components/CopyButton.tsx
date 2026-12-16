"use client";

import { Button, type ButtonProps, IconButton } from "@dar-khadija/ui";
import { Copy } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

export interface CopyButtonProps extends Pick<ButtonProps, "variant" | "size"> {
  text: string;
  label?: string;
  /** Shows only the icon. The label is read out. */
  iconOnly?: boolean;
}

const SHOWN_FOR = 2500;

/** Says "copied" for a moment, only when the browser really copied it. */
export function CopyButton({ text, label, iconOnly, ...look }: CopyButtonProps) {
  const t = useTranslations("dashboard.common");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), SHOWN_FOR);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // Refused by the browser. The text stays on screen to be copied by hand.
    }
  }

  return (
    <>
      {iconOnly ? (
        <IconButton
          icon={copied ? "check" : Copy}
          label={label ?? t("copy")}
          size="sm"
          variant="soft"
          onClick={copy}
        />
      ) : (
        <Button {...look} onClick={copy}>
          {copied ? t("copied") : (label ?? t("copy"))}
        </Button>
      )}
      <span role="status" className="sr-only">
        {copied && t("copied")}
      </span>
    </>
  );
}
