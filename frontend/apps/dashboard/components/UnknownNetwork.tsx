"use client";

import { Button } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { Refused } from "./Refused";

/** The whole page, when the server answers the dashboard only in certain networks and this is not one of them (016). */
export function UnknownNetwork() {
  const t = useTranslations("dashboard");

  return (
    <div className="flex min-h-dvh flex-col bg-surface">
      <Refused title={t("unknownNetwork.title")} text={t("unknownNetwork.text")}>
        <Button size="lg" onClick={() => window.location.reload()}>
          {t("common.retry")}
        </Button>
      </Refused>
    </div>
  );
}
