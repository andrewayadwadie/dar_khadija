"use client";

import { Alert, Button, Skeleton } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { usePermissions } from "@/lib/auth/use-permissions";
import { sectionOf } from "@/lib/navigation";
import { NoAccess } from "./NoAccess";
import { Main } from "./Page";

export interface PageGuardProps {
  /** What to show until the role is known. The 404 page has nothing to hide, so it shows at once. */
  whileLoading?: "skeleton" | "page";
  children: ReactNode;
}

/** Shows "no access" instead of a page that the role may not open. */
export function PageGuard({ whileLoading = "skeleton", children }: PageGuardProps) {
  const t = useTranslations("dashboard.common");
  const section = sectionOf(usePathname());
  const { admin, isError, retry, can } = usePermissions();

  if (!section || section.key === "overview") return children;
  if (admin) return can(section.permission) ? children : <NoAccess section={section} />;
  if (whileLoading === "page") return children;

  return (
    <Main>
      {isError ? (
        <LoadError onRetry={retry} />
      ) : (
        <div role="status" aria-label={t("loading")} className="grid gap-6">
          <div className="grid gap-2">
            <Skeleton className="h-12 w-60" />
            <Skeleton className="h-6 w-80 max-w-full" />
          </div>
          <Skeleton className="h-72 rounded-lg!" />
        </div>
      )}
    </Main>
  );
}

/** Instead of data that could not be loaded. */
export function LoadError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("dashboard.common");

  return (
    <Alert
      tone="danger"
      action={
        <Button variant="outline" size="sm" onClick={onRetry}>
          {t("retry")}
        </Button>
      }
    >
      {t("loadFailed")}
    </Alert>
  );
}
