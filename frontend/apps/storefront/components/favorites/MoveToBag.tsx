"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { QuickAdd, type QuickAddProps } from "../card/QuickAdd";

export function MoveToBag({
  onMove,
  removing,
  ...product
}: QuickAddProps & { onMove: () => void; removing: boolean }) {
  const t = useTranslations("storefront.favorites");
  const [added, setAdded] = useState(false);

  return (
    <QuickAdd
      {...product}
      label={t(added ? "added" : "move")}
      disabled={added || removing}
      onAdded={() => {
        // If removing the heart fails, the piece is still in the bag. Keep the heart available to retry.
        setAdded(true);
        onMove();
      }}
    />
  );
}
