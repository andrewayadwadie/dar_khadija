"use client";

import type { ReactNode } from "react";
import { WriteAccess } from "@/lib/write-access";

export { ReadOnlyForTests, useReadOnly } from "@/lib/write-access";

/** Managers see every tab and change nothing: only the Owner has settings.write. */
export function SettingsAccess({ children }: { children: ReactNode }) {
  return (
    <WriteAccess permission="settings.write" notice="dashboard.store.readOnly">
      {children}
    </WriteAccess>
  );
}
