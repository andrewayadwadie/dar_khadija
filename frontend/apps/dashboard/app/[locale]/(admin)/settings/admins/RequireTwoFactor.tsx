"use client";

import { useApi } from "@dar-khadija/api-client";
import { Icon, Switch, useLocale } from "@dar-khadija/ui";
import { useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { FormError } from "@/components/FormError";
import { useToast } from "@/components/ToastProvider";
import type { Admin } from "./admin";

const PATH = "/api/v1/admin/security-settings";

/** The rule that every admin needs two-step verification. */
export function RequireTwoFactor({ admins }: { admins: Admin[] | undefined }) {
  const t = useTranslations("dashboard.admins");
  const { num } = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();
  const api = useApi();
  const settings = api.useQuery("get", PATH);
  const save = api.useMutation("put", PATH, {
    onSuccess: (saved) => {
      queryClient.setQueryData(api.queryOptions("get", PATH).queryKey, saved);
      toast("success", t(saved.requireTwoFactorForAdmins ? "requireOn" : "requireOff"));
    },
  });
  const without = admins?.filter((admin) => !admin.twoFactorEnabled).length;
  const count =
    admins && without !== undefined
      ? ` ${t("withoutTwoFactor", { count: without, shown: num(without), total: num(admins.length) })}`
      : "";

  return (
    <section className="grid gap-4">
      <div className="flex items-center gap-4 rounded-lg bg-surface-brand p-5 lg:px-6">
        <span className="grid size-12 flex-none place-items-center rounded-full bg-surface-raised text-ink-heading max-sm:hidden">
          <Icon name={ShieldCheck} />
        </span>
        <Switch
          label={t("requireTitle")}
          description={<span className="text-ink">{t("requireText") + count}</span>}
          checked={settings.data?.requireTwoFactorForAdmins ?? false}
          disabled={!settings.data || save.isPending}
          onChange={(event) =>
            save.mutate({ body: { requireTwoFactorForAdmins: event.target.checked } })
          }
          className="flex-1"
        />
      </div>
      <FormError error={save.error ?? settings.error} />
    </section>
  );
}
