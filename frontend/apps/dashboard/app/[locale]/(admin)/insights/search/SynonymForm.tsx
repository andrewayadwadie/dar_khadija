"use client";

import { ApiError, type components, useApi } from "@dar-khadija/api-client";
import { Button, Chip, TextField, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { type SubmitEvent, useRef, useState } from "react";
import { FormError } from "@/components/FormError";

const MIN_WORDS = 2;
const MAX_WORDS = 10;
const MAX_LENGTH = 50;

const isOneWord = (text: string) => text !== "" && !/\s/.test(text);

export interface SynonymFormProps {
  group?: components["schemas"]["SynonymGroupView"];
  /** What a new group starts with. Of several words she picks one herself: a group joins single words. */
  start?: string;
  onSaved: () => void;
  onCancel: () => void;
}

/** The words of one group: 2 to 10, each added on its own. The API decides which words are the same. */
export function SynonymForm({ group, start = "", onSaved, onCancel }: SynonymFormProps) {
  const t = useTranslations("dashboard.insights.synonyms");
  const { num } = useLocale();
  const api = useApi();
  const create = api.useMutation("post", "/api/v1/admin/search-synonyms");
  const update = api.useMutation("put", "/api/v1/admin/search-synonyms/{id}");
  const first = start.trim();
  const [words, setWords] = useState(group?.words ?? (isOneWord(first) ? [first] : []));
  const [typed, setTyped] = useState(isOneWord(first) ? "" : first);
  const [mistake, setMistake] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const failure = create.error ?? update.error;
  const isFull = words.length >= MAX_WORDS;

  /** The list with what is in the field, or null when that cannot be added: the field then says why. */
  function withTyped(): string[] | null {
    const word = typed.trim();
    const problem = !isOneWord(word)
      ? t("oneWord")
      : word.length < 2
        ? t("tooShort")
        : words.some((other) => other.toLowerCase() === word.toLowerCase())
          ? t("twice")
          : words.length >= MAX_WORDS
            ? t("limit", { max: num(MAX_WORDS) })
            : undefined;
    setMistake(problem);
    if (problem) {
      input.current?.focus();
      return null;
    }
    setTyped("");
    return [...words, word];
  }

  function add() {
    const next = withTyped();
    if (!next) return;
    setWords(next);
    input.current?.focus();
  }

  async function save() {
    // A word she typed and did not add yet belongs to the group too.
    const next = typed.trim() ? withTyped() : words;
    if (!next) return;
    setWords(next);
    if (next.length < MIN_WORDS) {
      setMistake(t("tooFew"));
      input.current?.focus();
      return;
    }
    create.reset();
    update.reset();
    try {
      if (group) {
        await update.mutateAsync({ params: { path: { id: group.id } }, body: { words: next } });
      } else {
        await create.mutateAsync({ body: { words: next } });
      }
      onSaved();
    } catch (refusal) {
      if (!(refusal instanceof ApiError)) return;
      const word = refusal.errors?.words?.[0];
      if (refusal.code === "SYNONYM_WORD_TAKEN" && word) setMistake(t("taken", { word }));
      if (refusal.code === "VALIDATION_FAILED") setMistake(t("refused"));
    }
  }

  /** What the field says is not said again above it. */
  const onField =
    mistake !== undefined &&
    failure instanceof ApiError &&
    (failure.code === "SYNONYM_WORD_TAKEN" || failure.code === "VALIDATION_FAILED");

  return (
    <>
      <div className="grid min-h-0 flex-1 content-start gap-5 overflow-y-auto overscroll-contain p-6">
        <FormError error={onField ? null : failure} />
        <p className="text-body-sm text-ink-muted">{t("formLead", { max: num(MAX_WORDS) })}</p>
        {words.length > 0 && (
          <ul aria-label={t("words")} className="flex flex-wrap gap-2">
            {words.map((word) => (
              <li key={word}>
                <Chip
                  onRemove={() => {
                    setWords(words.filter((other) => other !== word));
                    setMistake(undefined);
                  }}
                >
                  {word}
                </Chip>
              </li>
            ))}
          </ul>
        )}
        {/* Enter adds the word; the group is saved with its own button. */}
        <form
          noValidate
          onSubmit={(event: SubmitEvent<HTMLFormElement>) => {
            event.preventDefault();
            add();
          }}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3"
        >
          <TextField
            ref={input}
            dir="auto"
            label={t("word")}
            hint={isFull ? t("limit", { max: num(MAX_WORDS) }) : t("wordHint")}
            maxLength={MAX_LENGTH}
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value);
              setMistake(undefined);
            }}
            error={mistake}
          />
          <Button type="submit" variant="outline" disabled={isFull} className="mt-7">
            {t("addWord")}
          </Button>
        </form>
      </div>
      <div className="flex flex-none gap-3 border-t border-line px-6 py-4">
        <Button loading={create.isPending || update.isPending} onClick={() => void save()}>
          {t("save")}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          {t("cancel")}
        </Button>
      </div>
    </>
  );
}
