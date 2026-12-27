import type { useTranslations } from "next-intl";
import { z } from "./zod";

const MAX_NAME = 100;

/** An admin's full name, with the limits of the API. */
export const nameSchema = (t: ReturnType<typeof useTranslations<"dashboard.admins.form">>) =>
  z.string().trim().min(1, t("nameNeeded")).max(MAX_NAME, t("nameTooLong"));
