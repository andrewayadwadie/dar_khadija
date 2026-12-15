"use client";

import { usePing } from "@dar-khadija/api-client";
import { useSample } from "./Example";

/** Proves that the app reaches the API through the generated client. */
export function ApiVersion() {
  const text = useSample();
  const { data, error } = usePing();

  return (
    <p className="text-body-sm text-ink-muted">
      {text.apiVersion}:{" "}
      <bdi dir="ltr" data-testid="api-version" className="font-semibold text-ink">
        {data?.version ?? error?.code ?? text.apiWaiting}
      </bdi>
    </p>
  );
}
