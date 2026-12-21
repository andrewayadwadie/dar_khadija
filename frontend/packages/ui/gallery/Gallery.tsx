"use client";

import type { ReactNode } from "react";
import { LanguageSwitch, type ProductCardImage, ThemeToggle } from "../src";
import { ApiVersion } from "./ApiVersion";
import { Basics, Layout } from "./Basics";
import { useSample } from "./Example";
import { Feedback } from "./Feedback";
import { Forms, Navigation } from "./Forms";
import { Motion } from "./Motion";
import { Shop } from "./Shop";

/** The same page in both apps. The apps decide when it exists: never in a release build. */
export function Gallery({
  children,
  productCardImages,
}: {
  children?: ReactNode;
  productCardImages?: ProductCardImage[];
}) {
  const text = useSample();

  return (
    <main className="mx-auto grid max-w-max grid-cols-1 gap-16 px-4 py-12 md:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="grid gap-2">
          <h1 className="font-display text-heading-1 text-ink-heading">{text.title}</h1>
          <p>{text.lead}</p>
          <ApiVersion />
        </div>
        <div className="flex items-center gap-2">
          <LanguageSwitch />
          <ThemeToggle />
        </div>
      </div>
      <Layout />
      <Basics />
      <Forms />
      <Navigation />
      <Feedback />
      <Shop productCardImages={productCardImages} />
      {children}
      <Motion />
    </main>
  );
}
