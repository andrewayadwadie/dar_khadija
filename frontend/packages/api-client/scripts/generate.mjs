// Downloads the API's own OpenAPI document and generates the types from it.
// Run with "pnpm gen:api" while the API is running, then commit both files.
import { writeFile } from "node:fs/promises";
import openapiTS, { astToString } from "openapi-typescript";

const apiUrl = process.env.API_URL ?? "https://localhost:7001";
const documentUrl = new URL("/openapi/v1.json", apiUrl);
const packageRoot = new URL("../", import.meta.url);

let document;
try {
  const response = await fetch(documentUrl);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  document = await response.json();
} catch (error) {
  const reason = error.cause?.code ?? error.message;
  console.error(
    `Could not read ${documentUrl} (${reason}). Start the API first with ./scripts/dev.sh`,
  );
  process.exit(1);
}

const types = astToString(await openapiTS(document));
await writeFile(new URL("openapi.json", packageRoot), `${JSON.stringify(document, null, 2)}\n`);
await writeFile(
  new URL("src/schema.d.ts", packageRoot),
  `// Generated from openapi.json by "pnpm gen:api". Do not edit.\n\n${types}`,
);
console.log("Updated openapi.json and src/schema.d.ts");
