"use client";

import { formatShortDate, formatTime, Phone } from "@dar-khadija/i18n";
import {
  Alert,
  Badge,
  Button,
  Select,
  Skeleton,
  TextArea,
  useLocale,
  whatsAppLink,
} from "@dar-khadija/ui";
import { Phone as PhoneIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Fragment, type ReactNode, useEffect, useRef, useState } from "react";
import { Card } from "@/components/Card";
import { LoadError } from "@/components/PageGuard";
import { PageHeader } from "@/components/PageHeader";
import { useToast } from "@/components/ToastProvider";
import { usePermissions } from "@/lib/auth/use-permissions";
import { useCodeText } from "@/lib/use-error-text";
import { MessageBadges } from "../columns";
import { type MessageStatus, statuses } from "../filters";
import { greetings, MAX_NOTE, type Message } from "../messages";
import { GONE, STALE, useMessage } from "./useMessage";

type Changes = ReturnType<typeof useMessage>;

/** "٢٦ ديسمبر ١٠:٠١ ص" */
function useMoment() {
  const { lang } = useLocale();
  return (at: string) => `${formatShortDate(at, lang)} ${formatTime(at, lang)}`;
}

/** One message: what she wrote, how to answer her, and how far the staff are with it. */
export function MessageView({ id }: { id: number }) {
  const t = useTranslations("dashboard.messages");
  const { lang } = useLocale();
  const { can } = usePermissions();
  const codeText = useCodeText();
  const changes = useMessage(id);
  const { message, failed } = changes;
  const canWrite = can("messages.write");
  const breadcrumbs = [
    { label: t("title"), href: `/${lang}/messages` },
    { label: t("message.text") },
  ];

  if (!message) {
    return (
      <>
        <PageHeader title={t("message.text")} breadcrumbs={breadcrumbs} />
        {failed === GONE ? (
          <Alert tone="warning">{codeText(failed)}</Alert>
        ) : failed ? (
          <LoadError onRetry={changes.retry} />
        ) : (
          <Skeleton className="h-72 rounded-lg!" />
        )}
      </>
    );
  }

  return (
    <>
      <PageHeader title={t("message.title", { name: message.name })} breadcrumbs={breadcrumbs} />
      <div className="grid gap-2">
        <MessageBadges {...message} email={message.email.state} />
        {!message.isChecked && (
          <p className="text-body-sm text-ink-muted">{t("message.notChecked")}</p>
        )}
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Words message={message} changes={changes} canWrite={canWrite} />
        <div className="grid min-w-0 gap-6">
          <Contact message={message} />
          {message.orderNumber && <Order message={message} />}
          <FollowUp message={message} changes={changes} canWrite={canWrite} />
        </div>
      </div>
    </>
  );
}

/** What she wrote, and the two ways to answer. Who has it stands before them. */
function Words({ message, changes, canWrite }: Parts) {
  const t = useTranslations("dashboard.messages.message");
  const moment = useMoment();
  const { email, status } = message;

  return (
    <Card title={t("text")}>
      <p dir="auto" className="text-body-lg whitespace-pre-line wrap-anywhere text-ink">
        {message.message}
      </p>
      <p className="text-body-sm text-ink-muted">
        {email.sentAt
          ? t("email.Sent", { date: moment(email.sentAt) })
          : t(`email.${email.state}`, { date: "" })}
      </p>
      {status !== "Spam" && (
        <>
          <WhoHasIt message={message} />
          {changes.problem?.task === "take" && <Problem changes={changes} />}
          <div className="flex flex-wrap gap-3">
            {canWrite && (
              <Button
                href={whatsAppLink(message.phone, greetings[message.locale])}
                newTab
                iconStart="whatsapp"
                // The link opens by itself; only a new message is there to be taken.
                onClick={status === "New" ? () => void changes.take() : undefined}
              >
                {t("reply")}
              </Button>
            )}
            <Button href={`tel:${message.phone}`} variant="outline" iconStart={PhoneIcon}>
              {t("call")}
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}

/** While somebody answers her: whether that is this admin. The API knows the staff by their names. */
function WhoHasIt({ message: { status, handledBy } }: { message: Message }) {
  const t = useTranslations("dashboard.messages.message");
  const { admin } = usePermissions();
  if (status !== "InProgress" || !admin) return null;

  return handledBy === admin.fullName ? (
    <Alert tone="success">{t("taken")}</Alert>
  ) : (
    <Alert tone="warning">
      <p>{t.rich("withColleague", { admin: () => <bdi>{handledBy}</bdi> })}</p>
    </Alert>
  );
}

function Contact({ message }: { message: Message }) {
  const t = useTranslations("dashboard.messages");
  const moment = useMoment();
  const rows: [string, ReactNode][] = [
    [t("message.name"), <bdi key="name">{message.name}</bdi>],
    [t("message.phone"), <Phone key="phone">{message.phone}</Phone>],
    [t("topic"), t(`topics.${message.type}`)],
    [t("message.language"), t(`message.languages.${message.locale}`)],
    [
      t("message.sentAt"),
      <time key="sent" dateTime={message.sentAt}>
        {moment(message.sentAt)}
      </time>,
    ],
  ];

  return (
    <Card
      title={t("message.contact")}
      action={<Badge>{t(message.hasAccount ? "message.hasAccount" : "message.guest")}</Badge>}
    >
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-body">
        {rows.map(([name, value]) => (
          <Fragment key={name}>
            <dt className="text-ink-muted">{name}</dt>
            <dd className="wrap-anywhere text-ink">{value}</dd>
          </Fragment>
        ))}
      </dl>
    </Card>
  );
}

/** The order she named, if there is one. Its number can be read off a parcel, so it does not prove who she is. */
function Order({ message: { order, orderNumber } }: { message: Message }) {
  const t = useTranslations("dashboard.messages.message");
  const { lang } = useLocale();

  return (
    <Card title={t("order")}>
      {order ? (
        <Link
          href={`/${lang}/orders/${order.id}`}
          className="self-start font-semibold text-accent-text underline underline-offset-4"
        >
          <bdi dir="ltr">{order.number}</bdi>
        </Link>
      ) : (
        <>
          <bdi dir="ltr" className="self-start font-semibold wrap-anywhere">
            {orderNumber}
          </bdi>
          <p className="text-body-sm text-ink-muted">{t("orderNotFound")}</p>
        </>
      )}
      {order?.isOfAnotherPhone && <Alert tone="warning">{t("otherPhone")}</Alert>}
    </Card>
  );
}

function FollowUp({ message, changes, canWrite }: Parts) {
  const t = useTranslations("dashboard.messages");
  const toast = useToast();
  const moment = useMoment();
  const whoHasIt = useRef<HTMLParagraphElement>(null);
  const [wanted, want] = useState<MessageStatus>();
  const { problem, busy } = changes;
  const isLocked = problem?.code === STALE || problem?.code === GONE;

  // What she used can be gone after a change. The focus then goes to what it did.
  const acted = useRef(false);
  useEffect(() => {
    if (!acted.current) return;
    acted.current = false;
    const active = document.activeElement;
    if (!active || active === document.body) whoHasIt.current?.focus({ preventScroll: true });
  }, [message.status, problem]);

  async function move(status: MessageStatus) {
    acted.current = true;
    want(status);
    const changed = await changes.setStatus(status);
    want(undefined);
    if (!changed) return;
    toast(
      "success",
      t(
        status === "Spam"
          ? "message.movedToSpam"
          : message.status === "Spam"
            ? "message.newAgain"
            : "message.statusChanged",
      ),
    );
  }

  return (
    <Card title={t("message.followUp")}>
      <p
        ref={whoHasIt}
        tabIndex={-1}
        className="rounded-xs text-body-sm text-ink-muted outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
      >
        {message.handledBy && message.handledAt
          ? t.rich("message.handledBy", {
              admin: () => <bdi className="text-ink">{message.handledBy}</bdi>,
              date: moment(message.handledAt),
            })
          : t("message.notHandled")}
      </p>
      {canWrite &&
        (message.status === "Spam" ? (
          <Button
            variant="outline"
            className="self-start"
            loading={busy === "status"}
            disabled={isLocked}
            onClick={() => void move("New")}
          >
            {t("message.notSpam")}
          </Button>
        ) : (
          <Select
            label={t("message.status")}
            value={wanted ?? message.status}
            disabled={isLocked}
            onChange={({ currentTarget: { value } }) => void move(value as MessageStatus)}
            options={statuses.map((status) => ({ value: status, label: t(`statuses.${status}`) }))}
          />
        ))}
      {problem && problem.task !== "take" && (
        <Problem
          changes={changes}
          onReload={() => {
            acted.current = true;
            void changes.reload();
          }}
        />
      )}
      <Note message={message} changes={changes} canWrite={canWrite} disabled={isLocked} />
    </Card>
  );
}

/** What a change was refused with. After somebody else's change she reads the message again first. */
function Problem({
  changes: { problem, busy },
  onReload,
}: {
  changes: Changes;
  onReload?: () => void;
}) {
  const t = useTranslations("dashboard.messages.message");
  const codeText = useCodeText();
  if (!problem) return null;
  if (problem.task === "take" && problem.code !== GONE)
    return <Alert tone="danger">{t("notTaken")}</Alert>;

  const isStale = problem.code === STALE;
  return (
    <Alert
      tone="danger"
      action={
        isStale && (
          <Button variant="outline" size="sm" loading={busy === "reload"} onClick={onReload}>
            {t("reload")}
          </Button>
        )
      }
    >
      {isStale ? t("stale") : codeText(problem.code)}
    </Alert>
  );
}

function Note({ message, changes, canWrite, disabled }: Parts & { disabled: boolean }) {
  const t = useTranslations("dashboard.messages.message");
  const toast = useToast();
  const { internalNote } = message;
  /** What she typed, and the note it began with. Kept when the message is loaded again: she wrote it. */
  const [draft, setDraft] = useState<{ text: string; from: string | null }>();
  const note = draft?.text ?? internalNote ?? "";
  // A colleague wrote another one meanwhile, and saving hers takes its place.
  const other = draft && draft.from !== internalNote ? internalNote : null;

  if (!canWrite) {
    return (
      internalNote && (
        <p dir="auto" className="text-body whitespace-pre-line wrap-anywhere">
          {internalNote}
        </p>
      )
    );
  }

  return (
    <form
      className="grid gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        const isSaved = note.trim() === (internalNote ?? "");
        if (!isSaved && !(await changes.saveNote(note.trim() || null))) return;
        setDraft(undefined);
        toast("success", t("noteSaved"));
      }}
    >
      {other && (
        <div className="grid gap-1 rounded-sm bg-surface-sunken px-4 py-3 text-body-sm">
          <p className="text-ink-muted">{t("noteNow")}</p>
          <p dir="auto" className="whitespace-pre-line wrap-anywhere text-ink">
            {other}
          </p>
        </div>
      )}
      <TextArea
        label={t("note")}
        hint={t("notePrivate")}
        value={note}
        maxLength={MAX_NOTE}
        rows={3}
        onChange={({ currentTarget: { value } }) =>
          setDraft((before) => ({ text: value, from: before ? before.from : internalNote }))
        }
      />
      <Button
        type="submit"
        variant="outline"
        size="sm"
        className="justify-self-start"
        loading={changes.busy === "note"}
        disabled={disabled}
      >
        {t("saveNote")}
      </Button>
    </form>
  );
}

interface Parts {
  message: Message;
  changes: Changes;
  canWrite: boolean;
}
