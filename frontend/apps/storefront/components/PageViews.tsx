"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { countView } from "@/lib/visits";

/** Counts the pages she opens. Another filter, colour or search text is still the same page. */
export function PageViews() {
  const path = usePathname();
  useEffect(() => countView(path), [path]);
  return null;
}
