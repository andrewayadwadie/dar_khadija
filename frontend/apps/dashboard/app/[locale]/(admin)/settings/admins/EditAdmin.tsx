"use client";

import { useApi } from "@dar-khadija/api-client";
import { formatDate } from "@dar-khadija/i18n";
import {
  Avatar,
  Button,
  Icon,
  type IconProps,
  Select,
  Switch,
  TextField,
  useLocale,
} from "@dar-khadija/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { useForm } from "react-hook-form";
import { FormError } from "@/components/FormError";
import { type Role, roles } from "@/components/RoleBadge";
import { useToast } from "@/components/ToastProvider";
import { usePermissions } from "@/lib/auth/use-permissions";
import { nameSchema } from "@/lib/name-schema";
import type { OpenDialog } from "@/lib/use-dialog-state";
import { useRefresh } from "@/lib/use-refresh";
import { useWhen } from "@/lib/use-when";
import { z } from "@/lib/zod";
import { AdminDrawer } from "./AdminDrawer";
import type { Admin } from "./admin";

const FORM = "edit-admin";

interface Changes {
  fullName: string;
  role: Role;
  isActive: boolean;
}

interface SecurityActions {
  onResetPassword: (admin: Admin) => void;
  onTurnOffTwoFactor: (admin: Admin) => void;
}

/** Name and role are one call and the account's state another, so only what changed is sent. */
function useSave(onSaved: () => void) {
  const api = useApi();
  const refresh = useRefresh();
  const { admin: me } = usePermissions();
  const update = api.useMutation("put", "/api/v1/admin/users/{id}");
  const setActive = api.useMutation("patch", "/api/v1/admin/users/{id}/active");

  return {
    pending: update.isPending || setActive.isPending,
    error: update.error ?? setActive.error,
    async save(admin: Admin, { fullName, role, isActive }: Changes) {
      const params = { path: { id: admin.id } };
      try {
        if (fullName !== admin.fullName || role !== admin.role) {
          await update.mutateAsync({ params, body: { fullName, role } });
        }
        if (isActive !== admin.isActive) {
          await setActive.mutateAsync({ params, body: { isActive } });
        }
        onSaved();
      } catch {
        // Shown above the form.
      } finally {
        // Also after a failure: the first of the two calls may have worked.
        refresh.admins();
        if (admin.id === me?.id) refresh.me();
      }
    },
  };
}

export function EditAdmin({
  admin,
  dialog,
  lastOwner,
  ...actions
}: { admin: Admin; dialog: OpenDialog; lastOwner: boolean } & SecurityActions) {
  const t = useTranslations("dashboard.admins.form");
  const toast = useToast();
  const { pending, error, save } = useSave(() => {
    toast("success", t("saved"));
    dialog.close();
  });
  const leaveFor = (open: (admin: Admin) => void) => (subject: Admin) => {
    dialog.close();
    open(subject);
  };

  return (
    <AdminDrawer
      dialog={dialog}
      title={t("editTitle")}
      form={FORM}
      submit={t("save")}
      loading={pending}
    >
      <EditForm
        admin={admin}
        lastOwner={lastOwner}
        error={error}
        onSubmit={(changes) => save(admin, changes)}
        onResetPassword={leaveFor(actions.onResetPassword)}
        onTurnOffTwoFactor={leaveFor(actions.onTurnOffTwoFactor)}
      />
    </AdminDrawer>
  );
}

function EditForm({
  admin,
  lastOwner,
  error,
  onSubmit,
  onResetPassword,
  onTurnOffTwoFactor,
}: {
  admin: Admin;
  lastOwner: boolean;
  error: unknown;
  onSubmit: (changes: Changes) => void;
} & SecurityActions) {
  const t = useTranslations("dashboard");
  const { lang } = useLocale();
  const when = useWhen();
  const { admin: me } = usePermissions();
  const form = useForm<Changes>({
    resolver: zodResolver(
      z.object({
        fullName: nameSchema(useTranslations("dashboard.admins.form")),
        role: z.enum(roles),
        isActive: z.boolean(),
      }),
    ),
    defaultValues: { fullName: admin.fullName, role: admin.role, isActive: admin.isActive },
  });

  return (
    <form id={FORM} noValidate onSubmit={form.handleSubmit(onSubmit)} className="grid gap-5">
      <div className="flex items-center gap-3.5">
        <Avatar name={admin.fullName} size="lg" />
        <div className="min-w-0">
          <p className="truncate text-title-lg text-ink">{admin.fullName}</p>
          <p className="truncate text-body-sm text-ink-muted">
            <bdi dir="ltr">{admin.email}</bdi>
          </p>
        </div>
      </div>
      <FormError error={error} />
      <TextField
        {...form.register("fullName")}
        label={t("admins.form.name")}
        autoComplete="off"
        error={form.formState.errors.fullName?.message}
      />
      <Select
        {...form.register("role")}
        label={t("admins.role")}
        hint={t(lastOwner ? "admins.lastOwner" : "admins.form.roleHint")}
        // Not "disabled": the form would then leave the value out.
        options={(lastOwner ? [admin.role] : roles).map((role) => ({
          value: role,
          label: t(`roles.${role}`),
        }))}
      />
      <Switch
        {...form.register("isActive")}
        label={t("admins.form.activeLabel")}
        description={t("admins.form.activeText")}
        aria-disabled={lastOwner}
        onClick={(event) => lastOwner && event.preventDefault()}
        className="rounded-sm bg-surface-sunken p-4 has-aria-disabled:[&_input]:cursor-not-allowed has-aria-disabled:[&_input]:opacity-45"
      />
      {admin.id !== me?.id && (
        <section>
          <h3 className="border-b border-line pb-2 font-display text-heading-3 text-ink-heading">
            {t("admins.form.security")}
          </h3>
          <SecurityRow
            icon={ShieldCheck}
            title={t("twoFactor.name")}
            text={t(admin.twoFactorEnabled ? "twoFactor.on" : "twoFactor.off")}
          >
            {admin.twoFactorEnabled && (
              <Button variant="outline" size="sm" onClick={() => onTurnOffTwoFactor(admin)}>
                {t("admins.form.turnOff")}
              </Button>
            )}
          </SecurityRow>
          <SecurityRow
            icon={KeyRound}
            title={t("auth.password")}
            text={t("admins.form.passwordText")}
          >
            <Button variant="outline" size="sm" onClick={() => onResetPassword(admin)}>
              {t("admins.form.reset")}
            </Button>
          </SecurityRow>
        </section>
      )}
      <p className="text-body-sm text-ink-muted">
        {t("admins.form.dates", {
          login: admin.lastLoginAt ? when(admin.lastLoginAt) : t("admins.never"),
          created: formatDate(admin.createdAt, lang),
        })}
      </p>
    </form>
  );
}

function SecurityRow({
  icon,
  title,
  text,
  children,
}: {
  icon: IconProps["name"];
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 border-b border-line py-3.5">
      <Icon name={icon} className="text-ink-muted" />
      <div className="min-w-0 flex-1">
        <p className="text-label text-ink">{title}</p>
        <p className="text-body-sm text-ink-muted">{text}</p>
      </div>
      {children}
    </div>
  );
}
