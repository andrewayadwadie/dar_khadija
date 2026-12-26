import { type APIRequestContext, expect } from "@playwright/test";

/** The test mailbox of docker-compose.yml, which catches every email of the API. */
const mailbox = `http://localhost:${process.env.MAILPIT_WEB_PORT ?? 8025}/api/v1`;

export interface Email {
  Subject: string;
  To: { Address: string }[];
  HTML: string;
  Text: string;
}

/** The emails that hold `words`, such as the phone number of one test. */
export async function emailsWith(request: APIRequestContext, words: string) {
  const query = new URLSearchParams({ query: `"${words}"` });
  const found = await request.get(`${mailbox}/search?${query.toString()}`);
  expect(found.ok(), await found.text()).toBe(true);
  const { messages } = (await found.json()) as { messages: { ID: string }[] };
  return Promise.all(
    messages.map(
      async ({ ID }) => (await (await request.get(`${mailbox}/message/${ID}`)).json()) as Email,
    ),
  );
}

/** Waits for the one email with `words`. The API looks every 5 seconds for what is to be sent. */
export async function theEmailWith(request: APIRequestContext, words: string) {
  let emails: Email[] = [];
  await expect(async () => {
    emails = await emailsWith(request, words);
    expect(emails).toHaveLength(1);
  }).toPass({ timeout: 30_000 });
  return emails[0] as Email;
}

/** The link with which the staff answer: the number it opens and the greeting that is ready there. */
export function replyLink({ HTML }: Email) {
  const address = new URL(/https:\/\/wa\.me\/[^"]+/.exec(HTML)?.[0] ?? "");
  return { digits: address.pathname.slice(1), greeting: address.searchParams.get("text") };
}

/** The link with which the staff open the message in the dashboard. */
export const dashboardLink = ({ HTML }: Email) =>
  /https?:\/\/[^"]+\/messages\/\d+/.exec(HTML)?.[0] ?? "";
