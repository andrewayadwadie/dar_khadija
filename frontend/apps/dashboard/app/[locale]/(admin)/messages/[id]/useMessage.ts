"use client";

import { useApi } from "@dar-khadija/api-client";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { errorCode } from "@/lib/use-error-text";
import type { MessageStatus } from "../filters";
import { type Message, useRefreshMessages } from "../messages";

/** It is not what she read any more: she reads it again before she changes it. */
export const STALE = "CONCURRENCY_CONFLICT";
export const GONE = "MESSAGE_NOT_FOUND";

type Task = "take" | "status" | "note" | "reload";

/** One message, and the changes to it. Each sends the version she has read. */
export function useMessage(id: number) {
  const api = useApi();
  const queryClient = useQueryClient();
  const refresh = useRefreshMessages();
  const request = { params: { path: { id } } };
  const opening = ["post", "/api/v1/admin/messages/{id}/read", request] as const;
  // Opening it is reading it: this answers with the message, and only the first time is a change. It is not
  // asked again behind her back, because the version she sends has to be the one she has seen.
  const view = api.useQuery(...opening, {
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const { queryKey } = api.queryOptions(...opening);

  const take = api.useMutation("post", "/api/v1/admin/messages/{id}/take").mutateAsync;
  const setStatus = api.useMutation("put", "/api/v1/admin/messages/{id}/status").mutateAsync;
  const saveNote = api.useMutation("put", "/api/v1/admin/messages/{id}/note").mutateAsync;
  const [problem, setProblem] = useState<{ task: Task; code: string }>();
  const [busy, setBusy] = useState<Task>();
  const last = useRef<Promise<unknown>>(Promise.resolve());

  const read = () =>
    queryClient.fetchQuery({
      ...api.queryOptions("get", "/api/v1/admin/messages/{id}", request),
      staleTime: 0,
    });

  /** One after the other, so that each change starts from what the one before it left. */
  function run(task: Task, change: (seen: Message) => Promise<Message>) {
    const done = last.current.then(async () => {
      const seen = queryClient.getQueryData<Message>(queryKey);
      if (!seen) return undefined;
      setBusy(task);
      try {
        const message = await change(seen);
        queryClient.setQueryData(queryKey, message);
        setProblem(undefined);
        return message;
      } catch (error) {
        setProblem({ task, code: errorCode(error) });
        return undefined;
      } finally {
        setBusy(undefined);
        void refresh();
      }
    });
    last.current = done;
    return done;
  }

  return {
    message: view.data,
    failed: view.isError ? errorCode(view.error) : undefined,
    retry: () => void view.refetch(),
    problem,
    busy,
    reload: () => run("reload", read),
    /** Makes a new message hers. Of one that a colleague has by now it only says so. */
    take: () =>
      run("take", async () => {
        try {
          return await take(request);
        } catch (error) {
          if (errorCode(error) !== STALE) throw error;
          // At the same moment a colleague took it, or only opened it. Then it is still there to be taken.
          const now = await read();
          return now.status === "New" ? take(request) : now;
        }
      }),
    setStatus: (status: MessageStatus) =>
      run("status", ({ version }) => setStatus({ ...request, body: { status, version } })),
    saveNote: (note: string | null) =>
      run("note", ({ version }) => saveNote({ ...request, body: { note, version } })),
  };
}
