"use client";

import { useApi } from "@dar-khadija/api-client";
import { Button, Chip, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { LoadError } from "@/components/PageGuard";
import { PageHeader } from "@/components/PageHeader";
import { useDialogState } from "@/lib/use-dialog-state";
import { AddAdmin } from "./AddAdmin";
import { type Admin, isLastOwner, type Status, statuses, statusOf } from "./admin";
import { AdminsTable } from "./AdminsTable";
import { EditAdmin } from "./EditAdmin";
import { RequireTwoFactor } from "./RequireTwoFactor";
import { ResetPassword } from "./ResetPassword";
import { RoleCards } from "./RoleCards";
import { TurnOffTwoFactor } from "./TurnOffTwoFactor";

/** The most that the API gives at once. A shop's team is far smaller, so there are no pages. */
const PAGE_SIZE = 100;

export function Admins() {
  const t = useTranslations("dashboard.admins");
  const { num } = useLocale();
  const { data, isError, refetch } = useApi().useQuery("get", "/api/v1/admin/users", {
    params: { query: { page: 1, pageSize: PAGE_SIZE } },
  });
  const [filter, setFilter] = useState<Status | "all">("all");
  const add = useDialogState<true>();
  const edit = useDialogState<Admin>();
  const reset = useDialogState<Admin>();
  const turnOff = useDialogState<Admin>();

  const admins = data?.items;
  const having = (status: Status | "all") =>
    admins?.filter((admin) => status === "all" || statusOf(admin) === status) ?? [];

  return (
    <>
      <PageHeader
        title={t("title")}
        lead={t("lead")}
        action={
          <Button iconStart="plus" onClick={() => add.show(true)}>
            {t("add")}
          </Button>
        }
      />
      <RequireTwoFactor admins={admins} />
      {isError ? (
        <LoadError onRetry={() => void refetch()} />
      ) : (
        <>
          <RoleCards admins={admins} />
          <div role="group" aria-label={t("filter")} className="flex flex-wrap gap-2">
            {(["all", ...statuses] as const).map((status) => (
              <Chip key={status} selected={status === filter} onClick={() => setFilter(status)}>
                {t(status)} {/* While loading, only the room of the number. */}
                <span className={admins ? undefined : "invisible"}>
                  {num(having(status).length)}
                </span>
              </Chip>
            ))}
          </div>
          <AdminsTable
            admins={admins && having(filter)}
            onEdit={edit.show}
            onResetPassword={reset.show}
            onTurnOffTwoFactor={turnOff.show}
          />
          <p className="text-body-sm text-ink-muted">{t("lastOwner")}</p>
        </>
      )}
      {/* The edit form opens the two after it. It comes first, so it gives the focus back first. */}
      {add.subject && <AddAdmin key={`add-${add.visit}`} dialog={add} />}
      {edit.subject && (
        <EditAdmin
          key={`edit-${edit.visit}`}
          admin={edit.subject}
          lastOwner={isLastOwner(edit.subject, admins ?? [])}
          dialog={edit}
          onResetPassword={reset.show}
          onTurnOffTwoFactor={turnOff.show}
        />
      )}
      {reset.subject && (
        <ResetPassword key={`reset-${reset.visit}`} admin={reset.subject} dialog={reset} />
      )}
      {turnOff.subject && (
        <TurnOffTwoFactor
          key={`turn-off-${turnOff.visit}`}
          admin={turnOff.subject}
          dialog={turnOff}
        />
      )}
    </>
  );
}
