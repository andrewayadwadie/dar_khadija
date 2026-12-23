"use client";

import { ApiError, useApi } from "@dar-khadija/api-client";
import { formatNumber, type Locale } from "@dar-khadija/i18n";
import { Alert, Button, Modal, Skeleton, Toast } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import {
  addedTo,
  type Address,
  inLanguage,
  nameOf,
  useAddresses,
  useGovernorates,
  useKeepAddresses,
} from "@/lib/auth/useAddresses";
import { EmptyState } from "../EmptyState";
import { isRefusal, useRefusalText } from "../login/useRefusalText";
import { AccountCard } from "./AccountCard";
import { AddressCard } from "./AddressCard";
import { AddressForm, MOST_ADDRESSES } from "./AddressForm";

const ADD = "[data-add-address]";
const card = (id: number) => `[data-address="${id}"]`;
const title = (id: number) => `${card(id)} h2`;

/** Everything on the page of her addresses (010, FR-007). A form takes the place of the list while it is open. */
export function AddressList({ locale }: { locale: Locale }) {
  const t = useTranslations("storefront.account.addresses");
  const account = useTranslations("storefront.account");
  const refusalText = useRefusalText(locale);
  const list = useAddresses(locale);
  const governorates = useGovernorates(locale);
  const keep = useKeepAddresses(locale);
  const makeDefault = useApi().useMutation("post", "/api/v1/me/addresses/{id}/default");
  const remove = useApi().useMutation("delete", "/api/v1/me/addresses/{id}");

  const [form, setForm] = useState<Address | "new">();
  const [deleting, setDeleting] = useState<Address>();
  const [saved, setSaved] = useState<"saved" | "deleted" | "defaultChanged">();
  const root = useRef<HTMLDivElement>(null);
  /** What takes the focus once the page shows it, because what she pressed is gone. */
  const focusNext = useRef<string>(undefined);

  // Runs after the dialog's own effect: until that has closed it, nothing outside it can take the focus.
  useEffect(() => {
    const target = focusNext.current && root.current?.querySelector<HTMLElement>(focusNext.current);
    if (!target) return;
    focusNext.current = undefined;
    target.focus();
  });

  /** Shows her addresses as they are after a change, and where the change is. */
  async function show(answer: Address[], change: typeof saved, focus?: number) {
    await keep(answer);
    focusNext.current = focus === undefined ? ADD : title(focus);
    setSaved(change);
    setForm(undefined);
    setDeleting(undefined);
  }

  function open(next: Address | "new") {
    makeDefault.reset();
    setSaved(undefined);
    setForm(next);
  }

  function choose({ id }: Address) {
    setSaved(undefined);
    makeDefault.mutate(
      { params: { path: { id }, ...inLanguage(locale) } },
      {
        onSuccess: (answer) => show(answer, "defaultChanged", id),
        onError: rereadIfGone,
      },
    );
  }

  function erase({ id }: Address) {
    const all = list.data ?? [];
    const at = all.findIndex((address) => address.id === id);
    const neighbour = all[at + 1] ?? all[at - 1];
    remove.mutate(
      { params: { path: { id }, ...inLanguage(locale) } },
      {
        onSuccess: (answer) => show(answer, "deleted", neighbour?.id),
        onError: rereadIfGone,
      },
    );
  }

  /** She deleted it on another device, so this list is old. */
  function rereadIfGone(refusal: unknown) {
    if (isRefusal(refusal, "ADDRESS_NOT_FOUND")) void list.refetch();
  }

  const reasonOf = (error: unknown) =>
    isRefusal(error, "ADDRESS_NOT_FOUND") ? t("gone") : refusalText(error);

  const failure = list.error ?? governorates.error;
  if (!list.data || !governorates.data) {
    // After a 401 she is already on her way to the sign-in.
    if (!failure || (failure instanceof ApiError && failure.status === 401)) return <Placeholder />;
    return (
      <>
        <Alert tone="danger">{t("failed")}</Alert>
        <Button
          variant="outline"
          className="justify-self-start"
          onClick={() => {
            if (!list.data) void list.refetch();
            if (!governorates.data) void governorates.refetch();
          }}
        >
          {account("retry")}
        </Button>
      </>
    );
  }

  const addresses = list.data;
  const isFull = addresses.length >= MOST_ADDRESSES;
  const add = (
    <Button data-add-address iconStart="plus" size="lg" onClick={() => open("new")}>
      {t("add")}
    </Button>
  );

  return (
    <div ref={root} className="grid gap-6">
      {form ? (
        <AccountCard title={t(form === "new" ? "form.new" : "form.edit")} step="form" replacesPage>
          <AddressForm
            locale={locale}
            address={form === "new" ? undefined : form}
            governorates={governorates.data}
            onSaved={(answer) =>
              void show(answer, "saved", form === "new" ? addedTo(addresses, answer) : form.id)
            }
            onCancel={() => {
              focusNext.current = form === "new" ? ADD : `${card(form.id)} [data-edit]`;
              setForm(undefined);
            }}
            onOutdated={() => {
              void list.refetch();
              void governorates.refetch();
            }}
          />
        </AccountCard>
      ) : (
        <>
          {makeDefault.error && <Alert tone="danger">{reasonOf(makeDefault.error)}</Alert>}
          {governorates.data.length === 0 ? (
            <Alert>{t("notServing")}</Alert>
          ) : (
            isFull && <Alert>{t("limit", { count: formatNumber(MOST_ADDRESSES, locale) })}</Alert>
          )}
          {addresses.length > 0 ? (
            <ul className="grid gap-4">
              {addresses.map((address) => (
                <AddressCard
                  key={address.id}
                  address={address}
                  isBusy={
                    makeDefault.isPending && makeDefault.variables.params.path.id === address.id
                  }
                  onEdit={() => open(address)}
                  onMakeDefault={() => choose(address)}
                  onDelete={() => {
                    remove.reset();
                    setSaved(undefined);
                    setDeleting(address);
                  }}
                />
              ))}
            </ul>
          ) : (
            <EmptyState icon="pin" title={t("empty")} lead={t("emptyLead")}>
              {governorates.data.length > 0 && add}
            </EmptyState>
          )}
          {addresses.length > 0 && !isFull && governorates.data.length > 0 && (
            <div className="justify-self-start">{add}</div>
          )}
        </>
      )}
      <Modal
        open={deleting !== undefined}
        onClose={() => setDeleting(undefined)}
        title={t("deletion.title")}
        footer={
          <>
            <Button
              variant="secondary"
              loading={remove.isPending}
              onClick={() => deleting && erase(deleting)}
            >
              {t("deletion.confirm")}
            </Button>
            <Button variant="ghost" onClick={() => setDeleting(undefined)}>
              {account("cancel")}
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          {remove.error && <Alert tone="danger">{reasonOf(remove.error)}</Alert>}
          <p className="text-body break-words text-ink">
            {deleting && t("deletion.question", { name: nameOf(deleting) })}
          </p>
        </div>
      </Modal>
      <Toast tone="success" open={saved !== undefined} onClose={() => setSaved(undefined)}>
        {saved && t(saved)}
      </Toast>
    </div>
  );
}

function Placeholder() {
  return (
    <div aria-hidden className="grid gap-4">
      {Array.from({ length: 2 }, (_, index) => (
        <div key={index} className="grid gap-4 rounded-lg bg-surface-raised p-5 shadow-sm md:p-6">
          <Skeleton className="h-8 w-1/2" />
          <Skeleton className="h-19" />
          <Skeleton className="h-11.5 w-2/3" />
        </div>
      ))}
    </div>
  );
}
