"use client";

import { animate, spring } from "@dar-khadija/motion";
import { IconButton } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { useFavourite } from "@/lib/shop/ShopProvider";

export function FavoriteButton({
  productId,
  name,
  onRemove,
  busy,
}: {
  productId: number;
  name: string;
  onRemove?: () => void;
  busy?: boolean;
}) {
  const { active, toggle } = useFavourite(productId);
  const saved = Boolean(onRemove) || active;
  const t = useTranslations("storefront.quickAdd");
  const previous = useRef<ReturnType<typeof animate> | null>(null);
  useEffect(() => () => previous.current?.stop(), []);

  return (
    <IconButton
      icon="heart"
      size="sm"
      variant="soft"
      active={saved}
      label={t(saved ? "remove" : "save", { name })}
      aria-busy={busy || undefined}
      aria-disabled={busy || undefined}
      onClick={({ currentTarget }) => {
        if (busy) return;
        if (onRemove) onRemove();
        else void toggle();
        previous.current?.stop();
        const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        previous.current = reduced
          ? animate(currentTarget, { opacity: [0.65, 1] }, { duration: 0.2 })
          : animate(
              currentTarget,
              { scale: 1.25 },
              {
                type: spring,
                visualDuration: 0.12,
                bounce: 0.1,
                onComplete: () => {
                  previous.current = animate(
                    currentTarget,
                    { scale: 1 },
                    {
                      type: spring,
                      visualDuration: 0.18,
                      bounce: 0.15,
                    },
                  );
                },
              },
            );
      }}
    />
  );
}
