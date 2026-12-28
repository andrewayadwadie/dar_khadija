import ar from "../../../packages/i18n/src/messages/ar.json";
import en from "../../../packages/i18n/src/messages/en.json";
import { expect, test } from "vitest";
import { errorWords } from "./error-words";

test.each([
  ["ar", ar.storefront],
  ["en", en.storefront],
] as const)("the page without a frame says the same as the others (%s)", (locale, messages) =>
  expect(errorWords[locale]).toEqual({
    title: messages.error.title,
    text: messages.error.textWithoutContact,
    retry: messages.error.retry,
    home: messages.notFound.home,
  }),
);
