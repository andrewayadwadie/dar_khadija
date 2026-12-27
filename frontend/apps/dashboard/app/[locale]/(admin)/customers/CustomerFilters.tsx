"use client";

import { Button, Select, TextField, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { type KeyboardEvent, useState } from "react";
import { latin } from "@/lib/latin";
import type { usePrivateSearch } from "@/lib/use-private-search";
import {
  type Filters,
  genders,
  hasFilters,
  MAX_AGE,
  MAX_SEARCH,
  registrationDay,
  sorts,
} from "./filters";

interface CustomerFiltersProps {
  filters: Filters;
  search: ReturnType<typeof usePrivateSearch>["field"];
  onChange: (next: Partial<Filters>) => void;
}

/** The search, what the list leaves out, and its order. */
export function CustomerFilters({ filters, search, onChange }: CustomerFiltersProps) {
  const t = useTranslations("dashboard.customers");
  const tPeriod = useTranslations("dashboard.period");
  const { hasOrders, isBlocked, registeredFrom: from, registeredTo: to } = filters;

  return (
    <div
      role="search"
      aria-label={t("filters")}
      className="grid items-start gap-x-3 gap-y-4 sm:grid-cols-2 xl:grid-cols-6"
    >
      {/* In line with the fields beside it, below their labels. */}
      <div className="sm:col-span-2 xl:mt-7">
        <TextField
          {...search}
          aria-label={t("search")}
          placeholder={t("search")}
          maxLength={MAX_SEARCH}
        />
      </div>
      <Select
        label={t("gender")}
        value={filters.gender ?? ""}
        onChange={({ currentTarget: { value } }) =>
          onChange({ gender: genders.find((gender) => gender === value) })
        }
        options={[
          { value: "", label: t("all") },
          ...genders.map((gender) => ({ value: gender, label: t(`genders.${gender}`) })),
        ]}
      />
      <YesOrNo
        label={t("orders")}
        value={hasOrders}
        yes={t("withOrders")}
        no={t("withoutOrders")}
        onChange={(value) => onChange({ hasOrders: value })}
      />
      <YesOrNo
        label={t("account")}
        value={isBlocked}
        yes={t("blocked")}
        no={t("notBlocked")}
        onChange={(value) => onChange({ isBlocked: value })}
      />
      <Select
        label={t("sort")}
        value={filters.sort ?? "Newest"}
        onChange={({ currentTarget: { value } }) =>
          onChange({ sort: sorts.find((sort) => sort === value) })
        }
        options={sorts.map((sort) => ({ value: sort, label: t(`sorts.${sort}`) }))}
      />
      <Ages from={filters.ageFrom} to={filters.ageTo} onChange={onChange} />
      <div className="grid grid-cols-2 items-start gap-3 sm:col-span-2 xl:col-span-3">
        <Day
          label={t("registeredFrom")}
          value={from}
          onChange={(value) => onChange({ registeredFrom: value })}
        />
        <Day
          label={tPeriod("to")}
          spoken={t("registeredTo")}
          value={to}
          error={from && to && to < from ? tPeriod("backwards") : undefined}
          onChange={(value) => onChange({ registeredTo: value })}
        />
      </div>
      {hasFilters(filters) && (
        <Button
          variant="ghost"
          className="justify-self-start xl:mt-7"
          onClick={() =>
            onChange({
              gender: undefined,
              ageFrom: undefined,
              ageTo: undefined,
              hasOrders: undefined,
              isBlocked: undefined,
              registeredFrom: undefined,
              registeredTo: undefined,
            })
          }
        >
          {t("clear")}
        </Button>
      )}
    </div>
  );
}

function YesOrNo({
  label,
  value,
  yes,
  no,
  onChange,
}: {
  label: string;
  value?: boolean;
  yes: string;
  no: string;
  onChange: (value?: boolean) => void;
}) {
  const t = useTranslations("dashboard.customers");
  return (
    <Select
      label={label}
      value={value === undefined ? "" : String(value)}
      onChange={({ currentTarget }) =>
        onChange(currentTarget.value ? currentTarget.value === "true" : undefined)
      }
      options={[
        { value: "", label: t("all") },
        { value: "true", label: yes },
        { value: "false", label: no },
      ]}
    />
  );
}

/** Two ages. The list follows once she leaves the field, not with every digit. */
function Ages({
  from,
  to,
  onChange,
}: {
  from?: number;
  to?: number;
  onChange: (ages: Pick<Filters, "ageFrom" | "ageTo">) => void;
}) {
  const t = useTranslations("dashboard.customers");
  const tPeriod = useTranslations("dashboard.period");
  const { num } = useLocale();
  const shown = (age?: number) => (age === undefined ? "" : num(age));
  const keyOf = (from?: number, to?: number) => `${from}-${to}`;
  const [draft, setDraft] = useState({ for: "", from: "", to: "", isBackwards: false });
  // New ages, also after "back", take the place of what she typed.
  const typed =
    draft.for === keyOf(from, to)
      ? draft
      : { for: keyOf(from, to), from: shown(from), to: shown(to), isBackwards: false };

  function apply() {
    const [ageFrom, ageTo] = [readAge(typed.from), readAge(typed.to)];
    const isBackwards = ageFrom !== undefined && ageTo !== undefined && ageTo < ageFrom;
    setDraft({
      for: isBackwards ? typed.for : keyOf(ageFrom, ageTo),
      from: shown(ageFrom),
      to: shown(ageTo),
      isBackwards,
    });
    if (!isBackwards && (ageFrom !== from || ageTo !== to)) onChange({ ageFrom, ageTo });
  }

  const field = (name: "from" | "to") => ({
    value: typed[name],
    inputMode: "numeric" as const,
    maxLength: 3,
    onChange: ({ currentTarget: { value } }: { currentTarget: HTMLInputElement }) =>
      setDraft({ ...typed, [name]: value }),
    onBlur: () => apply(),
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key === "Enter") apply();
    },
  });

  return (
    <div className="grid grid-cols-2 items-start gap-3 sm:col-span-2">
      <TextField label={t("ageFrom")} {...field("from")} />
      <TextField
        label={tPeriod("to")}
        // Beside "age from" the word is enough to see, but not to hear.
        aria-label={t("ageTo")}
        error={typed.isBackwards ? t("ageBackwards") : undefined}
        {...field("to")}
      />
    </div>
  );
}

function readAge(text: string) {
  const digits = latin(text);
  return /^\d+$/.test(digits) ? Math.min(Number(digits), MAX_AGE) : undefined;
}

/** A day. While she types the year, the address waits for one that can be meant. */
function Day({
  label,
  spoken,
  value = "",
  error,
  onChange,
}: {
  label: string;
  /** The whole label, where the one on the screen only makes sense beside another field. */
  spoken?: string;
  value?: string;
  error?: string;
  onChange: (day?: string) => void;
}) {
  const [draft, setDraft] = useState({ for: value, text: value });

  return (
    <TextField
      type="date"
      label={label}
      aria-label={spoken}
      error={error}
      value={draft.for === value ? draft.text : value}
      onChange={({ currentTarget: { value: text } }) => {
        setDraft({ for: value, text });
        const day = registrationDay(text);
        if (day || !text) onChange(day);
      }}
    />
  );
}
