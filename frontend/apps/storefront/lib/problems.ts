import { createProblemReports } from "@dar-khadija/api-client";
import { pagePattern } from "./page-pattern";

export const { tellProblem, watchProblems } = createProblemReports("Storefront", pagePattern);
