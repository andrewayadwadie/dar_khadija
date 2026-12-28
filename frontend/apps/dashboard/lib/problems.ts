import { createProblemReports } from "@dar-khadija/api-client";

/** The page without the number of the order or customer it shows. */
export const pagePattern = (path: string) => path.replace(/\/\d+(?=\/|$)/g, "/[id]");

export const { tellProblem, watchProblems } = createProblemReports("Dashboard", pagePattern);
