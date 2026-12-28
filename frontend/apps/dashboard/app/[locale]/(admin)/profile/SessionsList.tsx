"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import { BidiText } from "@dar-khadija/i18n";
import { Badge, Button, Icon, Modal, Skeleton } from "@dar-khadija/ui";
import { Monitor, Smartphone, Tablet } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { FormError } from "@/components/FormError";
import { LoadError } from "@/components/PageGuard";
import { useToast } from "@/components/ToastProvider";
import { type OpenDialog, useDialogState } from "@/lib/use-dialog-state";
import { errorCode, useErrorText } from "@/lib/use-error-text";
import { useRefresh } from "@/lib/use-refresh";
import { useWhen } from "@/lib/use-when";

type Session = components["schemas"]["AdminSessionView"];

const NOT_FOUND = "SESSION_NOT_FOUND";

const devices = new Map([
  ["iPhone", Smartphone],
  ["Android", Smartphone],
  ["iPad", Tablet],
]);

/** Where she is signed in. Every admin sees only her own sessions. */
export function SessionsList() {
  const t = useTranslations("dashboard.profile.sessions");
  const tCommon = useTranslations("dashboard.common");
  const title = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const question = useDialogState<Session>();
  const [answered, setAnswered] = useState(0);
  // Read again on every visit, because a session can begin or end on another device at any time.
  const { data, isError, refetch } = useApi().useQuery(
    "get",
    "/api/v1/admin/auth/sessions",
    {},
    { staleTime: 0 },
  );

  // The button she pressed leaves with its session, so the focus would be lost with it.
  useEffect(() => {
    if (answered > 0) heading.current?.focus();
  }, [answered]);

  return (
    <section aria-labelledby={title} className="grid gap-3">
      <div className="grid gap-0.5">
        <h3 id={title} ref={heading} tabIndex={-1} className="text-label text-ink outline-none">
          {t("title")}
        </h3>
        <p className="text-body-sm text-ink-muted">{t("lead")}</p>
      </div>
      {data ? (
        <>
          <ul className="divide-y divide-line border-t border-line">
            {data.map((session) => (
              <Row key={session.id} session={session} onEnd={() => question.show(session)} />
            ))}
          </ul>
          {data.every(({ isCurrent }) => isCurrent) && (
            <p className="text-body-sm text-ink-muted">{t("noOthers")}</p>
          )}
        </>
      ) : isError ? (
        <LoadError onRetry={() => void refetch()} />
      ) : (
        <div role="status" aria-label={tCommon("loading")} className="grid gap-3">
          {[1, 2, 3].map((row) => (
            <Skeleton key={row} className="h-16" />
          ))}
        </div>
      )}
      {question.subject && (
        <EndDialog
          key={question.visit}
          session={question.subject}
          dialog={question}
          onAnswered={() => setAnswered((times) => times + 1)}
        />
      )}
    </section>
  );
}

function Row({ session, onEnd }: { session: Session; onEnd: () => void }) {
  const t = useTranslations("dashboard.profile.sessions");
  const when = useWhen();
  const name = useDeviceName()(session);

  return (
    <li className="flex items-center gap-4 py-3">
      <Icon
        name={devices.get(session.system ?? "") ?? Monitor}
        size={24}
        className="text-ink-muted"
      />
      <div className="min-w-0 flex-1 wrap-anywhere">
        <p className="text-label text-ink">
          <BidiText>{name}</BidiText>
        </p>
        <p className="text-body-sm text-ink-muted">
          {/* A narrow screen breaks the line between the parts, not inside them. */}
          <Address session={session} /> ·{" "}
          <span className="inline-block">
            {t("signedIn", { date: when(session.signedInAt) })}
            {!session.isCurrent && " ·"}
          </span>{" "}
          {!session.isCurrent && (
            <span className="inline-block">
              {t("lastActive", { date: when(session.lastActiveAt) })}
            </span>
          )}
        </p>
      </div>
      {session.isCurrent ? (
        <Badge tone="success">{t("current")}</Badge>
      ) : (
        <Button variant="ghost" size="sm" aria-label={t("endNamed", { name })} onClick={onEnd}>
          {t("end")}
        </Button>
      )}
    </li>
  );
}

function EndDialog({
  session,
  dialog,
  onAnswered,
}: {
  session: Session;
  dialog: OpenDialog;
  /** The session is over or was never hers, so the list no longer has it. */
  onAnswered: () => void;
}) {
  const t = useTranslations("dashboard.profile.sessions");
  const tCommon = useTranslations("dashboard.common");
  const name = useDeviceName()(session);
  const toast = useToast();
  const errorText = useErrorText();
  const refresh = useRefresh();
  const end = useApi().useMutation("delete", "/api/v1/admin/auth/sessions/{id}");
  const isSent = useRef(false);

  function answered() {
    refresh.sessions();
    dialog.close();
    onAnswered();
  }

  function submit() {
    // A second press, also one while the dialog closes, would ask once more.
    if (isSent.current) return;
    isSent.current = true;
    end.mutate(
      { params: { path: { id: session.id } } },
      {
        onSuccess: () => {
          answered();
          toast("success", t("ended"));
        },
        onError: (error) => {
          if (errorCode(error) === NOT_FOUND) {
            answered();
            toast("danger", errorText(error));
          } else {
            isSent.current = false;
          }
        },
      },
    );
  }

  return (
    <Modal
      open={dialog.open}
      onClose={dialog.close}
      title={t("question")}
      footer={
        <>
          <Button variant="secondary" loading={end.isPending} onClick={submit}>
            {t("endSession")}
          </Button>
          <Button variant="ghost" onClick={dialog.close}>
            {tCommon("cancel")}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 wrap-anywhere text-ink-muted">
        <p>
          {t.rich("consequence", {
            device: () => <BidiText>{name}</BidiText>,
            ip: () => <Address session={session} />,
          })}
        </p>
        <FormError error={errorCode(end.error) === NOT_FOUND ? undefined : end.error} />
      </div>
    </Modal>
  );
}

function Address({ session: { ip } }: { session: Session }) {
  const t = useTranslations("dashboard.common");
  return <bdi dir="ltr">{ip ?? t("none")}</bdi>;
}

/** "Chrome on Windows", or what is known of it. */
function useDeviceName() {
  const t = useTranslations("dashboard.profile.sessions");

  return ({ browser, system }: Session) => {
    if (browser && system) return t("name", { browser, system });
    if (system) return t("unknownBrowser", { system });
    return browser ?? t("unknownDevice");
  };
}
