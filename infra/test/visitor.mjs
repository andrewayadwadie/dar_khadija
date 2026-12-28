// A visitor from another network, who claims to come from somewhere else (requirement of 009). Runs in a container of its own:
//   node visitor.mjs <address of Caddy> <host of the dashboard>      with EMAIL and PASSWORD in the environment
// She signs in to the dashboard and prints the address that the API knows her by.
import { request } from "node:https";

const [address, host] = process.argv.slice(2);

const call = (method, path, body, headers = {}) =>
  new Promise((resolve, reject) => {
    const sent = request(
      {
        host: address,
        servername: host,
        method,
        path: `/api/v1/admin${path}`,
        // The certificate is one of the rehearsal.
        rejectUnauthorized: false,
        headers: {
          Host: host,
          "Content-Type": "application/json",
          "X-Forwarded-For": "6.6.6.6",
          "X-Dk-Visitor": "6.6.6.6",
          "CF-Connecting-IP": "6.6.6.6",
          Origin: `https://${host}`,
          ...headers,
        },
      },
      (answer) => {
        let text = "";
        answer.on("data", (part) => (text += part));
        answer.on("end", () =>
          answer.statusCode === 200
            ? resolve(JSON.parse(text))
            : reject(new Error(`${path}: ${answer.statusCode} ${text}`)),
        );
      },
    );
    sent.on("error", reject);
    sent.end(body && JSON.stringify(body));
  });

const { accessToken } = await call("POST", "/auth/login", {
  email: process.env.EMAIL,
  password: process.env.PASSWORD,
});
const sessions = await call("GET", "/auth/sessions", undefined, {
  Authorization: `Bearer ${accessToken}`,
});
console.log(sessions.find((session) => session.isCurrent).ip);
