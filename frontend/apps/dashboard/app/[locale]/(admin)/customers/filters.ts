import type { components } from "@dar-khadija/api-client";
import { readDay } from "@/lib/period";

type Schemas = components["schemas"];
type Gender = Schemas["Gender"];
type CustomerSort = Schemas["CustomerSort"];

export const genders = ["Female", "Male"] as const satisfies readonly Gender[];
export const sorts = [
  "Newest",
  "Name",
  "MostOrders",
  "MostSpent",
  "LastOrder",
] as const satisfies readonly CustomerSort[];

/** What the address says. What she looks for is not in it, because it is a name, a phone or an email. */
export interface Filters {
  gender?: Gender;
  /** In years, both included. */
  ageFrom?: number;
  ageTo?: number;
  hasOrders?: boolean;
  isBlocked?: boolean;
  /** Days in Cairo, both included. */
  registeredFrom?: string;
  registeredTo?: string;
  /** Without one: the newest first. */
  sort?: CustomerSort;
  page: number;
}

/** The API refuses a longer search. An email is the longest thing to look for. */
export const MAX_SEARCH = 254;
export const MAX_AGE = 120;
const LAST_DAY = "9000-01-01";

const wholeNumber = (text: string | null) =>
  text !== null && /^\d{1,9}$/.test(text) ? Number(text) : undefined;

function age(text: string | null) {
  const years = wholeNumber(text);
  return years !== undefined && years <= MAX_AGE ? years : undefined;
}

const yesOrNo = (text: string | null) =>
  text === "true" ? true : text === "false" ? false : undefined;

/** A day that the API takes. */
export function registrationDay(text: string | null) {
  const day = readDay(text);
  return day && day <= LAST_DAY ? day : undefined;
}

/** Anything in the address that is not valid is left out. */
export function readFilters(params: Pick<URLSearchParams, "get">): Filters {
  return {
    gender: genders.find((gender) => gender === params.get("gender")),
    ageFrom: age(params.get("ageFrom")),
    ageTo: age(params.get("ageTo")),
    hasOrders: yesOrNo(params.get("hasOrders")),
    isBlocked: yesOrNo(params.get("isBlocked")),
    registeredFrom: registrationDay(params.get("registeredFrom")),
    registeredTo: registrationDay(params.get("registeredTo")),
    sort: sorts.find((sort) => sort === params.get("sort") && sort !== "Newest"),
    page: wholeNumber(params.get("page")) || 1,
  };
}

/** The address of the list with these filters. */
export function filtersPath(path: string, { page, sort, ...filters }: Filters) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(filters))
    if (value !== undefined) params.set(name, String(value));
  if (sort && sort !== "Newest") params.set("sort", sort);
  if (page > 1) params.set("page", String(page));
  return params.size > 0 ? `${path}?${params}` : path;
}

/** What leaves customers out: everything but the order of the list and its page. */
export const chosenBy = (filters: Filters) => ({ ...filters, page: undefined, sort: undefined });

export const hasFilters = (filters: Filters) =>
  Object.values(chosenBy(filters)).some((value) => value !== undefined);
