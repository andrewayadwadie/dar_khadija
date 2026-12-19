"use client";

import { useApi } from "@dar-khadija/api-client";
import { Alert, Badge, Button, Icon, Skeleton, TextField, useLocale } from "@dar-khadija/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Controller, useWatch } from "react-hook-form";
import { Card } from "@/components/Card";
import { Choices } from "@/components/Choices";
import { FormError } from "@/components/FormError";
import { ImageField } from "@/components/ImageField";
import { LoadError } from "@/components/PageGuard";
import { RichTextEditor } from "@/components/RichTextEditor";
import { useToast } from "@/components/ToastProvider";
import { storefrontUrl } from "@/lib/storefront";
import { mergeFields, useSettingsForm } from "@/lib/use-settings-form";
import { useWhen } from "@/lib/use-when";
import { Conflict, type Difference } from "../../Conflict";
import { useReadOnly } from "../../read-only";
import { StickyBar } from "../../SaveBar";
import {
  type ContentLanguage,
  contentLanguages,
  excerpts,
  fieldOf,
  languageOf,
  missingIn,
  type PageDetails,
  type PageKey,
  type PageValues,
  pageSchema,
  plainText,
  SEO_MAX,
  storePath,
  suffixOf,
  toRequest,
  toValues,
} from "../pages";

const LIST = "/api/v1/admin/pages";
const PAGE = "/api/v1/admin/pages/{key}";

const languageNames = { ar: "العربية", en: "English" };

export function PageEditor({ page }: { page: PageKey }) {
  const t = useTranslations("dashboard");
  const { lang } = useLocale();
  const { data, isError, refetch } = useApi().useQuery("get", PAGE, {
    params: { path: { key: page } },
  });

  return (
    <div className="grid grid-cols-1 gap-4">
      <Link
        href={`/${lang}/settings/store/pages`}
        className="inline-flex min-h-11 items-center gap-1.5 justify-self-start text-label text-accent-text lg:hidden"
      >
        <Icon name="arrow-end" size={18} className="rotate-180" />
        {t("store.pages.back")}
      </Link>
      {data ? (
        <PageForm page={page} saved={data} />
      ) : isError ? (
        <LoadError onRetry={() => void refetch()} />
      ) : (
        <div role="status" aria-label={t("common.loading")}>
          <Skeleton className="h-200 rounded-lg!" />
        </div>
      )}
    </div>
  );
}

function PageForm({ page, saved }: { page: PageKey; saved: PageDetails }) {
  const t = useTranslations("dashboard.store.pages");
  const tStore = useTranslations("dashboard.store");
  const { num } = useLocale();
  const toast = useToast();
  const api = useApi();
  const queryClient = useQueryClient();
  const pathOfPage = { params: { path: { key: page } } };
  const query = api.queryOptions("get", PAGE, pathOfPage);
  const saveDraft = api.useMutation("put", "/api/v1/admin/pages/{key}/draft");
  const publishPage = api.useMutation("post", "/api/v1/admin/pages/{key}/publish");

  const readOnly = useReadOnly();
  const [language, setLanguage] = useState<ContentLanguage>("ar");
  /** She has asked to publish while something was missing. */
  const [wasRefused, setWasRefused] = useState(false);
  const body = useRef<{ focus: () => void }>(null);

  const {
    form,
    submit,
    submitThen,
    isDirty,
    isSaving,
    error,
    errorCount,
    conflict,
    base,
    discard,
    takeLatest,
    applyMine,
  } = useSettingsForm<PageValues, PageDetails, string>({
    saved,
    versionOf: ({ version }) => version,
    toValues,
    resolver: zodResolver(pageSchema(tStore, num)),
    save: (values, version) =>
      saveDraft.mutateAsync({ ...pathOfPage, body: toRequest(values, version) }),
    loadLatest: () => queryClient.fetchQuery({ ...query, staleTime: 0 }),
    merge: mergeFields,
    fieldOf,
    onMistakes: show,
    onSaved(next, isPublished) {
      queryClient.setQueryData(query.queryKey, next);
      void queryClient.invalidateQueries({ queryKey: api.queryOptions("get", LIST).queryKey });
      if (isPublished) setWasRefused(false);
      toast("success", t(isPublished ? "publishDone" : "draftSaved"));
    },
  });

  const { errors } = form.formState;
  const values = useWatch({ control: form.control }) as PageValues;
  const missing = missingIn(values);
  const suffix = suffixOf[language];
  const isLatest = !isDirty && base.publishedAt !== null && !base.hasUnpublishedChanges;

  /** Opens the language of the first of these fields, and puts her in it. */
  function show(fields: string[]) {
    const field = fields.find((each) => languageOf(each) === language) ?? fields[0];
    if (!field || field === "heroImageUrl") return;
    flushSync(() => setLanguage(languageOf(field)));
    if (field.startsWith("body")) body.current?.focus();
    else form.setFocus(field as keyof PageValues);
  }

  function publish() {
    if (missing.length > 0) {
      setWasRefused(true);
      show(missing);
      return;
    }
    submitThen((version) => publishPage.mutateAsync({ ...pathOfPage, body: { version } }));
  }

  function errorOf(field: Exclude<keyof PageValues, "heroImageUrl">) {
    const isNeeded = wasRefused && (missing as string[]).includes(field);
    return errors[field]?.message ?? (isNeeded ? t("neededToPublish") : undefined);
  }

  function badgeOf(each: ContentLanguage) {
    const isHere = (field: string) => field !== "heroImageUrl" && languageOf(field) === each;
    if (Object.keys(errors).some(isHere)) return <Badge tone="danger">{t("mistakes")}</Badge>;
    if (missing.some(isHere)) return <Badge tone="warning">{t("missing")}</Badge>;
    return null;
  }

  const text = (name: "title" | "seoTitle" | "seoDescription") => ({
    ...form.register(`${name}${suffix}`),
    label: t(name),
    error: errorOf(`${name}${suffix}`),
    lang: language,
    dir: language === "ar" ? "rtl" : "ltr",
    readOnly,
  });
  const counter = (name: "seoTitle" | "seoDescription", max: number) =>
    tStore("counter", { count: num(values[`${name}${suffix}`].trim().length), max: num(max) });

  const incomplete = contentLanguages.filter((each) =>
    missing.some((field) => languageOf(field) === each),
  );

  return (
    <form noValidate onSubmit={submit} className="grid grid-cols-1 gap-6">
      {conflict && (
        <Conflict
          savedAt={conflict.savedAt}
          savedBy={conflict.savedBy}
          differences={differences(form.getValues(), toValues(conflict), t)}
          onTakeLatest={takeLatest}
          onApplyMine={applyMine}
        />
      )}
      {errorCount > 0 && (
        <Alert tone="danger" title={tStore("errors.title")}>
          {tStore("errors.lead", { count: errorCount })}
        </Alert>
      )}
      <FormError error={error} />

      <Card
        title={t(`names.${page}`)}
        lead={t("lead", {
          ar: `/ar${storePath(page)}`,
          en: `/en${storePath(page)}`,
        })}
      >
        {/* A container, so that the language bar stacks when it cannot fit on a phone. */}
        <div className="@container flex flex-wrap items-center justify-between gap-3">
          <Choices
            label={t("language")}
            hideLabel
            look="bar"
            options={contentLanguages.map((each) => ({
              value: each,
              label: languageNames[each],
              lang: each,
              badge: badgeOf(each),
            }))}
            value={language}
            onChange={setLanguage}
          />
          {base.publishedAt && (
            <a
              href={`${storefrontUrl}/${language}${storePath(page)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 text-label text-accent-text underline-offset-4 hover:underline"
            >
              {t("viewInStore")}
              <span className="sr-only">({t("opensNewTab")})</span>
              <Icon name={ExternalLink} size={16} />
            </a>
          )}
        </div>

        {!readOnly && incomplete.length > 0 && (
          <Alert
            tone={wasRefused ? "danger" : "info"}
            title={
              wasRefused
                ? t("refusedTitle")
                : t("missingTitle", {
                    language: incomplete.length > 1 ? "both" : (incomplete[0] ?? "both"),
                  })
            }
          >
            {t("missingLead")}
          </Alert>
        )}

        <TextField key={`title${suffix}`} {...text("title")} />
        <Controller
          control={form.control}
          name="heroImageUrl"
          render={({ field, fieldState }) => (
            <ImageField
              label={t("heroImage")}
              value={field.value}
              onChange={(url) => field.onChange(url)}
              error={fieldState.error?.message}
              readOnly={readOnly}
              className="max-w-narrow"
            />
          )}
        />
        <Controller
          key={`body${suffix}`}
          control={form.control}
          name={`body${suffix}`}
          render={({ field }) => (
            <RichTextEditor
              ref={body}
              label={t("body")}
              hint={readOnly ? undefined : t("bodyHint")}
              error={errorOf(`body${suffix}`)}
              lang={language}
              value={field.value}
              onChange={field.onChange}
              readOnly={readOnly}
            />
          )}
        />
        <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
          <TextField
            key={`seoTitle${suffix}`}
            {...text("seoTitle")}
            hint={counter("seoTitle", SEO_MAX.title)}
          />
          <TextField
            key={`seoDescription${suffix}`}
            {...text("seoDescription")}
            hint={counter("seoDescription", SEO_MAX.description)}
          />
        </div>
      </Card>

      <PageBar
        page={base}
        state={conflict ? "conflict" : errorCount > 0 ? "errors" : isDirty ? "unsaved" : "saved"}
      >
        {!readOnly && isDirty && (
          <Button variant="ghost" disabled={isSaving} onClick={discard}>
            {tStore("bar.discard")}
          </Button>
        )}
        {!readOnly && (
          <>
            <Button
              type="submit"
              variant="outline"
              disabled={!isDirty || conflict !== null}
              loading={saveDraft.isPending}
              className="max-sm:flex-1"
            >
              {t("saveDraft")}
            </Button>
            {/* With a conflict the primary button is the one that settles it. */}
            <Button
              variant={conflict ? "outline" : "primary"}
              disabled={isLatest || conflict !== null}
              loading={isSaving}
              onClick={publish}
              className="max-sm:flex-1"
            >
              {t("publish")}
            </Button>
          </>
        )}
      </PageBar>
    </form>
  );
}

interface PageBarProps {
  page: PageDetails;
  state: "saved" | "unsaved" | "errors" | "conflict";
  children: React.ReactNode;
}

function PageBar({ page, state, children }: PageBarProps) {
  const t = useTranslations("dashboard.store.pages");
  const tBar = useTranslations("dashboard.store.bar");
  const when = useWhen();
  const { publishedAt, publishedBy, savedAt, hasUnpublishedChanges } = page;

  const detail = publishedAt
    ? publishedBy
      ? t("lastPublishedBy", { when: when(publishedAt), name: publishedBy })
      : t("lastPublished", { when: when(publishedAt) })
    : savedAt
      ? t("draftSavedAt", { when: when(savedAt) })
      : undefined;
  const text =
    state !== "saved"
      ? tBar(state)
      : hasUnpublishedChanges
        ? t("stateDraft")
        : t(publishedAt ? "statePublished" : "neverPublished");

  return (
    <StickyBar
      dot={state === "saved" && (hasUnpublishedChanges || !publishedAt) ? "unsaved" : state}
      text={text}
      detail={detail}
    >
      {children}
    </StickyBar>
  );
}

function differences(
  mine: PageValues,
  latest: PageValues,
  t: ReturnType<typeof useTranslations<"dashboard.store.pages">>,
): Difference[] {
  const found: Difference[] = [];
  if (mine.heroImageUrl !== latest.heroImageUrl) {
    const [a, b] = [mine.heroImageUrl ?? "", latest.heroImageUrl ?? ""];
    found.push({ field: t("heroImage"), mine: a, latest: b, ltr: true });
  }
  for (const each of contentLanguages) {
    const suffix = suffixOf[each];
    const language = languageNames[each];
    const add = (field: string, a: string, b: string) => {
      if (a === b) return;
      const [short, other] = excerpts(a, b);
      found.push({ field, mine: short, latest: other, ltr: each === "en" });
    };
    add(t("titleIn", { language }), mine[`title${suffix}`], latest[`title${suffix}`]);
    add(
      t("bodyIn", { language }),
      plainText(mine[`body${suffix}`].html),
      plainText(latest[`body${suffix}`].html),
    );
    add(t("seoTitleIn", { language }), mine[`seoTitle${suffix}`], latest[`seoTitle${suffix}`]);
    add(
      t("seoDescriptionIn", { language }),
      mine[`seoDescription${suffix}`],
      latest[`seoDescription${suffix}`],
    );
  }
  return found;
}
