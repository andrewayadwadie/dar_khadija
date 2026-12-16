"use client";

import { LanguageSwitch, ThemeToggle } from "@dar-khadija/ui";
import { Brand } from "../Brand";

export function AuthHeader() {
  return (
    <header className="flex items-center justify-between gap-4">
      <Brand />
      <div className="flex items-center gap-2">
        <LanguageSwitch variant="compact" />
        <ThemeToggle />
      </div>
    </header>
  );
}
