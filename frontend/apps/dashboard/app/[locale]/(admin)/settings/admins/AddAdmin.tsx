"use client";

import { useApi } from "@dar-khadija/api-client";
import { Alert, TextField } from "@dar-khadija/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { FormError } from "@/components/FormError";
import { type Role, roles } from "@/components/RoleBadge";
import { useToast } from "@/components/ToastProvider";
import { nameSchema } from "@/lib/name-schema";
import { createTemporaryPassword, MIN_PASSWORD } from "@/lib/password";
import type { OpenDialog } from "@/lib/use-dialog-state";
import { errorCode, useErrorText } from "@/lib/use-error-text";
import { useRefresh } from "@/lib/use-refresh";
import { z } from "@/lib/zod";
import { AdminDrawer } from "./AdminDrawer";
import { RoleChoice } from "./RoleChoice";
import { TemporaryPassword } from "./TemporaryPassword";

const FORM = "add-admin";

export function AddAdmin({ dialog }: { dialog: OpenDialog }) {
  const t = useTranslations("dashboard.admins.form");
  const toast = useToast();
  const refresh = useRefresh();
  const create = useApi().useMutation("post", "/api/v1/admin/users", {
    onSuccess: ({ fullName }) => {
      refresh.admins();
      toast("success", t("created", { name: fullName }));
      dialog.close();
    },
  });

  return (
    <AdminDrawer
      dialog={dialog}
      title={t("addTitle")}
      form={FORM}
      submit={t("create")}
      loading={create.isPending}
    >
      <AddForm
        error={create.error}
        onEdit={() => create.isError && create.reset()}
        onSubmit={(body) => create.mutate({ body })}
      />
    </AdminDrawer>
  );
}

interface NewAdmin {
  fullName: string;
  email: string;
  role: Role;
  temporaryPassword: string;
}

function AddForm({
  error,
  onEdit,
  onSubmit,
}: {
  error: unknown;
  /** The last answer no longer fits what is typed. */
  onEdit: () => void;
  onSubmit: (admin: NewAdmin) => void;
}) {
  const t = useTranslations("dashboard");
  const form = useForm<NewAdmin>({
    resolver: zodResolver(
      z.object({
        fullName: nameSchema(useTranslations("dashboard.admins.form")),
        email: z.email(t("auth.signIn.emailInvalid")),
        role: z.enum(roles),
        temporaryPassword: z.string().min(MIN_PASSWORD, t("errors.PASSWORD_TOO_SHORT")),
      }),
    ),
    // The role with the least access, so nobody gets more by accident.
    defaultValues: {
      fullName: "",
      email: "",
      role: "OrdersStaff",
      temporaryPassword: createTemporaryPassword(),
    },
  });
  const { errors } = form.formState;
  const errorText = useErrorText();
  const refused = error ? errorCode(error) : "";
  const emailTaken = refused === "ADMIN_EMAIL_TAKEN";
  const passwordRefused = refused.startsWith("PASSWORD_");
  const { setFocus } = form;

  useEffect(() => {
    if (emailTaken) setFocus("email");
    if (passwordRefused) setFocus("temporaryPassword");
  }, [emailTaken, passwordRefused, setFocus]);

  return (
    <form
      id={FORM}
      noValidate
      onSubmit={form.handleSubmit(onSubmit)}
      onChange={onEdit}
      className="grid gap-5"
    >
      {!emailTaken && !passwordRefused && <FormError error={error} />}
      <TextField
        {...form.register("fullName")}
        label={t("admins.form.name")}
        autoComplete="off"
        error={errors.fullName?.message}
      />
      <TextField
        {...form.register("email")}
        type="email"
        label={t("auth.email")}
        autoComplete="off"
        hint={t("admins.form.emailHint")}
        error={errors.email?.message ?? (emailTaken ? errorText(error) : undefined)}
      />
      <Controller
        control={form.control}
        name="role"
        render={({ field }) => <RoleChoice value={field.value} onChange={field.onChange} />}
      />
      <Controller
        control={form.control}
        name="temporaryPassword"
        render={({ field }) => (
          <TemporaryPassword
            ref={field.ref}
            value={field.value}
            onChange={(value) => {
              field.onChange(value);
              onEdit();
            }}
            hint={t("admins.form.temporaryHint")}
            error={
              errors.temporaryPassword?.message ?? (passwordRefused ? errorText(error) : undefined)
            }
          />
        )}
      />
      <Alert>{t("admins.form.sendNote")}</Alert>
    </form>
  );
}
