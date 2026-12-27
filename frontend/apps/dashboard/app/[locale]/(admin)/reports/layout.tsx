import { Suspense, type ReactNode } from "react";
import { Main } from "@/components/Page";
import { titled } from "@/lib/metadata";
import { Reports } from "./Reports";

export const generateMetadata = titled((t) => t.nav.reports);

export default function ReportsLayout({ children }: { children: ReactNode }) {
  return (
    <Main>
      <Suspense>
        <Reports>{children}</Reports>
      </Suspense>
    </Main>
  );
}
