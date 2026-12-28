// Visitors who never stop, while the rehearsal releases, closes and opens. Every answer has to be 200 (SC-003).
//   node traffic.mjs <file for the report> <user:password> <address>…      ends with SIGTERM
import { writeFileSync } from "node:fs";

const [report, credentials, ...addresses] = process.argv.slice(2);
const headers = {
  Authorization: `Basic ${Buffer.from(credentials).toString("base64")}`,
};
const failures = [];
let answers = 0;
let goesOn = true;

async function visit(place) {
  while (goesOn) {
    const address = addresses[place++ % addresses.length];
    const time = new Date().toISOString().slice(11, 23);
    try {
      const answer = await fetch(address, {
        headers,
        redirect: "manual",
        signal: AbortSignal.timeout(20_000),
      });
      await answer.arrayBuffer();
      if (answer.status !== 200)
        failures.push(`${time} ${answer.status} ${address}`);
    } catch (error) {
      failures.push(`${time} ${error.cause?.code ?? error.name} ${address}`);
    }
    answers++;
  }
}

process.on("SIGTERM", () => (goesOn = false));
await Promise.all(Array.from({ length: 6 }, (_, place) => visit(place)));
writeFileSync(
  report,
  `${JSON.stringify({ answers, failures: failures.length })}\n${failures.slice(0, 20).join("\n")}\n`,
);
