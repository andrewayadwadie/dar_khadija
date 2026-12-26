"use client";

import { ApiProvider, type components } from "@dar-khadija/api-client";
import { formatNumber, type Locale } from "@dar-khadija/i18n";
import {
  Alert,
  AlertPanel,
  Button,
  Select,
  TextArea,
  TextField,
  whatsAppLink,
} from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { type SubmitEvent, useId, useLayoutEffect, useRef, useState } from "react";
import { sendWithRenewal } from "@/lib/auth/renewSession";
import { useProfile } from "@/lib/auth/useProfile";
import { plainText } from "@/lib/plain-text";
import { useInTurn, useIsCustomer } from "@/lib/shop/ShopProvider";
import {
  type ContactField,
  contactFields,
  type ContactRefusal,
  useContactErrorText,
} from "./useContactErrorText";
import { useHumanCheck } from "./useHumanCheck";

export interface ContactFormProps {
  locale: Locale;
  /** The shop's number, offered when sending fails. Null: it has none. */
  whatsApp: string | null;
  /** Of Turnstile. Null: nobody checks who sends the form. */
  siteKey: string | null;
}

type MessageType = components["schemas"]["ContactMessageType"];

const topics: MessageType[] = ["Inquiry", "Complaint", "OrderIssue", "Other"];

/** ContactText in the Domain. */
const MAX_NAME = 100;
const MAX_ORDER_NUMBER = 30;
const MIN_MESSAGE = 10;
const MAX_MESSAGE = 2000;
/** From here on the counter is also read out. */
const NEAR_THE_END = 1900;

/** The form of the contact page (014 US1). A signed-in customer finds her name and phone in it. */
export function ContactForm(props: ContactFormProps) {
  const [send] = useState(() => sendWithRenewal());
  return (
    // Her session comes as cookies of the storefront's own address.
    <ApiProvider baseUrl="" fetch={send}>
      <Contact {...props} />
    </ApiProvider>
  );
}

function Contact({ locale, whatsApp, siteKey }: ContactFormProps) {
  const t = useTranslations("storefront.contact.form");
  const explain = useContactErrorText(locale);
  const inTurn = useInTurn();
  const isCustomer = useIsCustomer();
  const { data: profile } = useProfile(isCustomer);
  const { place, hasBox, start, readToken, reset } = useHumanCheck(siteKey, locale);
  const [view, setView] = useState<"first" | "sent" | "another">("first");
  /** Only what she touched, so her details never take its place, not even that of a field she emptied. */
  const [typed, setTyped] = useState<Partial<Record<ContactField, string>>>({});
  const [refusal, setRefusal] = useState<ContactRefusal>({});
  const [isSending, setSending] = useState(false);
  /** The text that was sent last, and its key. */
  const last = useRef<{ text: string; sendKey: string }>(undefined);
  const root = useRef<HTMLDivElement>(null);
  const counterId = useId();

  const her = isCustomer ? profile : undefined;
  const values: Record<ContactField, string> = {
    name: typed.name ?? her?.fullName ?? "",
    phone: typed.phone ?? her?.phone ?? "",
    type: typed.type ?? "",
    orderNumber: typed.orderNumber ?? "",
    message: typed.message ?? "",
  };
  const used = plainText(values.message).length;

  const focus = (selector: string) =>
    root.current?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: false });

  /** What she pressed made way for this, so it takes the focus, unless she has moved on. */
  useLayoutEffect(() => {
    if (view === "first" || document.activeElement !== document.body) return;
    focus(view === "sent" ? "[data-sent]" : '[name="type"]');
  }, [view]);

  function refuse(reason: ContactRefusal) {
    setRefusal(reason);
    const first = contactFields.find((field) => reason.fields?.[field]);
    if (first) focus(`[name="${first}"]`);
  }

  function change(field: ContactField, value: string) {
    setTyped((before) => ({ ...before, [field]: value }));
    // What she has just mended is not wrong any more.
    setRefusal(({ text, fields }) => ({ text, fields: { ...fields, [field]: undefined } }));
  }

  function check({ name, phone, type, orderNumber, message }: typeof values) {
    const { length } = message;
    const wrong: Partial<Record<ContactField, string | false>> = {
      name: (!name && t("errors.noName")) || (name.length > MAX_NAME && t("errors.nameTooLong")),
      phone: !phone && t("errors.phone"),
      type: !type && t("errors.noTopic"),
      orderNumber: orderNumber.length > MAX_ORDER_NUMBER && t("errors.orderNumberTooLong"),
      message:
        (length < MIN_MESSAGE && t("errors.messageTooShort")) ||
        (length > MAX_MESSAGE && t("errors.messageTooLong")),
    };
    const fields: ContactRefusal["fields"] = {};
    for (const field of contactFields) if (wrong[field]) fields[field] = wrong[field];
    return Object.keys(fields).length > 0 ? fields : undefined;
  }

  async function send(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSending) return;
    const written = {
      name: plainText(values.name),
      phone: values.phone.trim(),
      type: values.type,
      orderNumber: plainText(values.orderNumber),
      message: plainText(values.message),
    };
    const fields = check(written);
    if (fields) return refuse({ fields });
    const subject = new FormData(event.currentTarget).get("subject") as string;

    // The same key while she repeats a text whose answer was lost, or the shop would get it twice. Another text
    // with the old key would be taken for the old one.
    const text = JSON.stringify(written);
    if (last.current?.text !== text) last.current = { text, sendKey: crypto.randomUUID() };
    const { sendKey } = last.current;

    setSending(true);
    setRefusal({});
    try {
      // Not in turn: she may wait here for a while, and nothing else has to.
      const token = await readToken();
      await inTurn((api) =>
        api.POST("/api/v1/contact", {
          params: { query: { lang: locale } },
          body: {
            ...written,
            sendKey,
            type: written.type as MessageType,
            orderNumber: written.orderNumber || null,
            token,
            subject,
          },
        }),
      );
      last.current = undefined;
      setTyped(({ name, phone }) => ({ name, phone }));
      setView("sent");
    } catch (error) {
      reset();
      refuse(explain(error));
    }
    setSending(false);
  }

  const field = (name: ContactField) => ({
    name,
    value: values[name],
    error: refusal.fields?.[name],
    onChange: ({ target }: { target: { value: string } }) => change(name, target.value),
  });

  return (
    <div
      ref={root}
      key={view}
      className="grid grid-cols-1 rounded-lg bg-surface-raised p-5 shadow-sm md:p-8"
    >
      {view === "sent" ? (
        // It takes the focus, so a screen reader reads it without a live region.
        <div
          data-sent
          tabIndex={-1}
          className="grid justify-items-start gap-5 rounded-sm transition-opacity duration-base ease-out starting:opacity-0"
        >
          <AlertPanel tone="success" title={t("sent")} className="w-full">
            {t("sentLead")}
          </AlertPanel>
          <Button variant="outline" onClick={() => setView("another")}>
            {t("again")}
          </Button>
        </div>
      ) : (
        // "post", so that a press before the page is ready does not write her details into the address.
        <form
          method="post"
          noValidate
          onFocus={start}
          onSubmit={(event) => void send(event)}
          className="grid grid-cols-1 gap-5"
        >
          <h2 className="font-display text-heading-2 text-ink-heading">{t("title")}</h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <TextField
              {...field("name")}
              label={t("name")}
              dir={values.name ? "auto" : undefined}
              autoComplete="name"
              required
            />
            <TextField
              {...field("phone")}
              type="tel"
              label={t("phone")}
              hint={t("phoneHint")}
              autoComplete="tel"
              required
            />
            <Select
              {...field("type")}
              label={t("topic")}
              placeholder={t("chooseTopic")}
              options={topics.map((value) => ({ value, label: t(`topics.${value}`) }))}
              required
            />
            <TextField
              {...field("orderNumber")}
              label={t("orderNumber")}
              hint={t("orderNumberHint")}
              dir="ltr"
              autoComplete="off"
            />
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            <TextArea
              {...field("message")}
              label={t("message")}
              rows={6}
              // An empty field with "auto" would start at the left.
              dir={values.message ? "auto" : undefined}
              aria-describedby={counterId}
              required
            />
            <p
              id={counterId}
              aria-live={used >= NEAR_THE_END ? "polite" : "off"}
              className={`text-body-sm ${used > MAX_MESSAGE ? "text-danger" : "text-ink-muted"}`}
            >
              {t("counter", { used: formatNumber(used, locale) })}
            </p>
          </div>
          {/* Nobody sees it or reaches it, so whoever fills it in is a program. */}
          <div aria-hidden className="sr-only">
            <input name="subject" tabIndex={-1} autoComplete="off" />
          </div>
          {refusal.text && <Failed text={refusal.text} whatsApp={whatsApp} />}
          <p role="status" className={isSending && hasBox ? "text-ink" : "sr-only"}>
            {isSending && t(hasBox ? "tick" : "sending")}
          </p>
          <Button type="submit" size="lg" loading={isSending} className="justify-self-start">
            {t("send")}
          </Button>
          {siteKey && (
            // Room for the box that a few have to tick, so nothing moves when it comes. It is 300 px wide, which takes
            // some of the card's edge on a narrow screen, or 150 px and higher on the narrowest. A line of text under
            // it would make it 7 px higher.
            <div
              ref={place}
              className="min-h-16.25 leading-0 max-[348px]:min-h-35 min-[348px]:max-[372px]:-mx-3"
            />
          )}
        </form>
      )}
    </div>
  );
}

/** What she cannot mend in the form. WhatsApp opens beside this page, so what she typed stays. */
function Failed({ text, whatsApp }: { text: string; whatsApp: string | null }) {
  const t = useTranslations("storefront.contact");
  return (
    <Alert tone="danger" className="transition-opacity duration-base ease-out starting:opacity-0">
      <p>
        {text}
        {whatsApp && ` ${t("form.errors.orWhatsApp")}`}
      </p>
      {whatsApp && (
        <Button
          variant="outline"
          size="sm"
          iconStart="whatsapp"
          href={whatsAppLink(whatsApp, t("greeting"))}
          newTab
          className="mt-3"
        >
          {t("whatsApp")}
        </Button>
      )}
    </Alert>
  );
}
