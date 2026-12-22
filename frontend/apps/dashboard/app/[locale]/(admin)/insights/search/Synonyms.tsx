"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import {
  Button,
  Chip,
  Drawer,
  Icon,
  IconButton,
  Modal,
  Skeleton,
  useLocale,
} from "@dar-khadija/ui";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { FormError } from "@/components/FormError";
import { LoadError } from "@/components/PageGuard";
import { useToast } from "@/components/ToastProvider";
import { useDialogState } from "@/lib/use-dialog-state";
import { useReadOnly } from "@/lib/write-access";
import { SynonymForm } from "./SynonymForm";

type Group = components["schemas"]["SynonymGroupView"];
/** The group to change, or the words that a new one starts with. */
type Subject = { group?: Group; start?: string };

const LIST = "/api/v1/admin/search-synonyms";

export interface SynonymsProps {
  /** A text from the report, for a new group. */
  taken?: string;
  /** The form that it was put in is closed. */
  onDone: () => void;
}

/** Words that mean the same, so that a search for one finds the others (FR-013). */
export function Synonyms({ taken, onDone }: SynonymsProps) {
  const t = useTranslations("dashboard.insights.synonyms");
  const { t: ui, lang } = useLocale();
  const readOnly = useReadOnly();
  const api = useApi();
  const queryClient = useQueryClient();
  const toast = useToast();
  const list = api.useQuery("get", LIST);
  const remove = api.useMutation("delete", "/api/v1/admin/search-synonyms/{id}");
  const drawer = useDialogState<Subject>();
  const [confirming, setConfirming] = useState<Group>();
  // A text from the report opens the form by itself.
  const open = drawer.open || (taken !== undefined && !readOnly);
  const subject = drawer.subject ?? { start: taken };
  const title = t(subject.group ? "editTitle" : "add");
  const nameOf = ({ words }: Group) => new Intl.ListFormat(lang, { type: "unit" }).format(words);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["get", LIST] });
  function close() {
    drawer.close();
    onDone();
  }

  async function erase() {
    if (!confirming) return;
    try {
      await remove.mutateAsync({ params: { path: { id: confirming.id } } });
      toast("success", t("deleted"));
    } catch {
      // Shown above the list, which may be out of date.
    }
    setConfirming(undefined);
    void refresh();
  }

  if (list.isError) return <LoadError onRetry={() => void list.refetch()} />;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-narrow text-body-sm text-ink-muted">{t("lead")}</p>
        {!readOnly && (
          <Button iconStart="plus" onClick={() => drawer.show({})}>
            {t("add")}
          </Button>
        )}
      </div>
      <FormError error={remove.error} />
      {!list.data ? (
        <div role="status" className="grid gap-2" aria-busy aria-label={t("loading")}>
          {[1, 2, 3].map((key) => (
            <Skeleton key={key} className="h-16 rounded-md" />
          ))}
        </div>
      ) : list.data.length === 0 ? (
        <div className="grid justify-items-center gap-4 rounded-md border border-dashed border-line-strong p-10 text-center">
          <Icon name="search" size={32} className="text-ink-muted" />
          <p className="text-body text-ink">{t("empty")}</p>
        </div>
      ) : (
        <ul
          aria-label={t("title")}
          className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface-raised"
        >
          {list.data.map((group) => (
            <li key={group.id} className="flex items-center gap-3 px-4 py-3">
              <span className="flex min-w-0 flex-1 flex-wrap gap-2">
                {group.words.map((word) => (
                  <Chip key={word} readOnly>
                    <bdi>{word}</bdi>
                  </Chip>
                ))}
              </span>
              {!readOnly && (
                <span className="flex flex-none gap-1">
                  <IconButton
                    icon={Pencil}
                    variant="quiet"
                    label={t("edit", { words: nameOf(group) })}
                    onClick={() => drawer.show({ group })}
                  />
                  <IconButton
                    icon="trash"
                    variant="quiet"
                    label={t("delete", { words: nameOf(group) })}
                    className="text-danger!"
                    onClick={() => {
                      remove.reset();
                      setConfirming(group);
                    }}
                  />
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      <Drawer open={open} onClose={close} label={title} className="sm:max-w-130!">
        <div className="flex flex-none items-center justify-between gap-4 border-b border-line px-6 py-4.5">
          <h2 className="font-display text-heading-3 text-ink-heading">{title}</h2>
          <IconButton icon="close" variant="quiet" label={ui("close")} onClick={close} />
        </div>
        <SynonymForm
          key={drawer.visit}
          group={subject.group}
          start={subject.start}
          onSaved={() => {
            toast("success", t("saved"));
            void refresh();
            close();
          }}
          onCancel={close}
        />
      </Drawer>

      <Modal
        open={confirming !== undefined}
        onClose={() => setConfirming(undefined)}
        title={t("confirmTitle")}
        footer={
          <>
            <Button loading={remove.isPending} onClick={erase}>
              {t("confirm")}
            </Button>
            <Button variant="ghost" onClick={() => setConfirming(undefined)}>
              {t("cancel")}
            </Button>
          </>
        }
      >
        <p className="text-body text-ink">
          {t("confirmLead", { words: confirming ? nameOf(confirming) : "" })}
        </p>
      </Modal>
    </>
  );
}
