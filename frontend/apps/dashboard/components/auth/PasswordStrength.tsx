"use client";

import { cx } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { passwordStrength } from "@/lib/password";

const levels = [
  { name: "empty", text: "text-ink-muted", bar: "" },
  { name: "weak", text: "text-danger", bar: "bg-danger" },
  { name: "fair", text: "text-warning", bar: "bg-warning" },
  { name: "strong", text: "text-success", bar: "bg-success" },
  { name: "veryStrong", text: "text-success", bar: "bg-success" },
] as const;

export function PasswordStrength({ password }: { password: string }) {
  const t = useTranslations("dashboard.password");
  const strength = passwordStrength(password);
  const level = levels[strength] ?? levels[0];

  return (
    <div className="grid gap-1.5">
      <div aria-hidden className="flex gap-1.5">
        {levels.slice(1).map(({ name }, index) => (
          <span
            key={name}
            className={cx(
              "h-1.5 flex-1 rounded-pill",
              index < strength ? level.bar : "bg-line",
            )}
          />
        ))}
      </div>
      <p aria-live="polite" className={cx("text-body-sm font-medium", level.text)}>
        {t("strength", { level: t(level.name) })}
      </p>
    </div>
  );
}
