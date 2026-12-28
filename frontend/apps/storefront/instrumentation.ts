import { reportServerProblem } from "@dar-khadija/api-client";
import type { Instrumentation } from "next";

/** Of the request only the pattern of its page is told on, never its address or its headers. */
export const onRequestError: Instrumentation.onRequestError = (error, _request, { routePath }) =>
  reportServerProblem("Storefront", error, routePath);
