import ar from "../../../packages/i18n/src/messages/ar.json";
import en from "../../../packages/i18n/src/messages/en.json";
import { expect, test } from "vitest";
import { errorWords } from "./error-words";

test.each([
  ["ar", ar.dashboard],
  ["en", en.dashboard],
] as const)("the page without a frame says the same as the others (%s)", (locale, messages) => {
  const { text, ...words } = errorWords[locale];
  expect(`${text}: {time}.`).toBe(messages.error.text);
  expect(words).toEqual({
    title: messages.error.title,
    retry: messages.common.retry,
    home: messages.notFound.home,
  });
});
