"use client";

import { BrokenPage, type BrokenPageProps } from "@/components/BrokenPage";

/** For the pages without a menu, such as the sign-in, and when the menu itself broke. */
export default function PageError(props: BrokenPageProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-surface">
      <BrokenPage {...props} />
    </div>
  );
}
