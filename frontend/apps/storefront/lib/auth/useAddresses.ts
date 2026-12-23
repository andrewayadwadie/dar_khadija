import { type components, useApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { useKeepAnswer } from "./useKeepAnswer";

export type Address = components["schemas"]["AddressView"];
export type Governorate = components["schemas"]["PublicGovernorate"];

/** The governorates' names are in the language of the page. */
export const inLanguage = (locale: Locale) => ({ query: { lang: locale } });

/** Her addresses: the default first, then the newest. */
export const useAddresses = (locale: Locale) =>
  useApi().useQuery("get", "/api/v1/me/addresses", { params: inLanguage(locale) });

/** Every change answers with all her addresses, because it can move the default. */
export const useKeepAddresses = (locale: Locale) =>
  useKeepAnswer<Address[]>(
    useApi().queryOptions("get", "/api/v1/me/addresses", { params: inLanguage(locale) }).queryKey,
  );

/** The governorates the shop delivers to, in its own order. */
export const useGovernorates = (locale: Locale) =>
  useApi().useQuery("get", "/api/v1/governorates", { params: inLanguage(locale) });

/** What she calls the address, or else where it is. */
export const nameOf = ({ label, city }: Address) => label ?? city;

/** The one that a save added: its answer has all her addresses. */
export const addedTo = (before: Address[], answer: Address[]) =>
  answer.find(({ id }) => !before.some((address) => address.id === id))?.id;
