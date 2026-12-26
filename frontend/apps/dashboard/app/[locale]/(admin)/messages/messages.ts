"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import { useQueryClient } from "@tanstack/react-query";

export type Message = components["schemas"]["AdminMessageView"];
export type MessageRow = components["schemas"]["AdminMessageRow"];

export const COUNTS = "/api/v1/admin/messages/counts";
/** Begins the key of every list. What she looks for is never part of a key: it can be a name or a phone. */
export const LISTS = "dashboard-messages";
export const MAX_NOTE = 500;

const COUNTS_EVERY = 60_000;

/**
 * What the staff answer with, in the language of the page she wrote from and not of the dashboard.
 * The email to the brand opens WhatsApp with the same words (ContactEmail.cs).
 */
export const greetings: Record<Message["locale"], string> = {
  Ar: "مرحباً، معكِ دار خديجة بخصوص رسالتكِ إلينا.",
  En: "Hello, this is Dar Khadija about the message you sent us.",
};

/** How many messages have each status, and whether emails fail. The menu and the list ask with one voice. */
export function useMessageCounts() {
  return useApi().useQuery("get", COUNTS, undefined, { refetchInterval: COUNTS_EVERY });
}

/** Reads the lists and the counts again, after every change. */
export function useRefreshMessages() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [["get", COUNTS], [LISTS]].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );
}
