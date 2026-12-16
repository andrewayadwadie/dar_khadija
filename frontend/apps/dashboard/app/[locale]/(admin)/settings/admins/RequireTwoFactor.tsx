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
  const count = (having: number, total: number) =>
    t("withoutTwoFactor", { count: having, shown: num(having), total: num(total) });

  return (
    <section className="grid gap-4">
      <div className="flex items-center gap-4 rounded-lg bg-surface-brand p-5 lg:px-6">
        <span className="grid size-12 flex-none place-items-center rounded-full bg-surface-raised text-ink-heading max-sm:hidden">
          <Icon name={ShieldCheck} />
        </span>
        <Switch
          label={t("requireTitle")}
          description={
            <span className="text-ink">
              {t("requireText")}{" "}
              {admins && without !== undefined ? (
                count(without, admins.length)
              ) : (
                // Keeps the room of the sentence, which may need one more line.
                <span aria-hidden className="invisible">
                  {count(2, 3)}
                </span>
              )}
            </span>
          }
          checked={settings.data?.requireTwoFactorForAdmins ?? false}
          disabled={!settings.data}
          // Not "disabled" while saving: the switch would lose the focus.
          aria-disabled={save.isPending || undefined}
          onChange={(event) => {
            if (save.isPending) return;
            save.mutate({ body: { requireTwoFactorForAdmins: event.target.checked } });
          }}
          className="flex-1"
        />
      </div>
      <FormError error={save.error ?? settings.error} />
    </section>
  );
}
