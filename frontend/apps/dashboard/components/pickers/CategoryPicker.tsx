"use client";

import { useApi } from "@dar-khadija/api-client";
import { Checkbox, FieldMessage, fieldAria, Skeleton } from "@dar-khadija/ui";
import { type Ref, useId } from "react";
import { useCategoryChoices } from "@/app/[locale]/(admin)/catalog/products/products";
import { LoadError } from "@/components/PageGuard";

export interface CategoryPickerProps {
  label: string;
  hint?: string;
  /** Replaces the hint. */
  error?: string;
  /** The ids in the order she chose them. */
  value: number[];
  onChange: (value: number[]) => void;
  disabled?: boolean;
  /** Points at the first category, which takes the focus when something is wrong. */
  ref?: Ref<HTMLInputElement>;
}

/** Some of the shop's categories, each a checkbox; a child says which parent it is under. */
export function CategoryPicker({
  label,
  hint,
  error,
  value,
  onChange,
  disabled,
  ref,
}: CategoryPickerProps) {
  const id = useId();
  const choices = useCategoryChoices();
  const tree = useApi().useQuery("get", "/api/v1/admin/categories");

  return (
    <fieldset {...fieldAria(id, { hint, error })} className="grid grid-cols-1 gap-1.5">
      <legend className="mb-1.5 text-label text-ink">{label}</legend>
      {tree.isError ? (
        <LoadError onRetry={() => void tree.refetch()} />
      ) : (
        <div className="grid max-h-80 gap-x-6 gap-y-3 overflow-y-auto rounded-sm border-[1.5px] border-line-strong bg-surface-raised p-4 sm:grid-cols-2">
          {choices
            ? choices.map((category, at) => (
                <Checkbox
                  key={category.id}
                  ref={at === 0 ? ref : undefined}
                  label={category.label}
                  checked={value.includes(category.id)}
                  disabled={disabled}
                  onChange={(event) =>
                    onChange(
                      event.currentTarget.checked
                        ? [...value, category.id]
                        : value.filter((each) => each !== category.id),
                    )
                  }
                />
              ))
            : [1, 2, 3, 4].map((key) => <Skeleton key={key} className="h-6" />)}
        </div>
      )}
      <FieldMessage id={id} hint={hint} error={error} />
    </fieldset>
  );
}
