// Sets up Umami as the shop needs it (016): takes away the password that everybody knows, and adds the shop under the number
// that its pages already send. Read by "node" inside the container from scripts/data.sh, with its values in the environment.
// It can run again and then changes nothing.
const {
  UMAMI_ADMIN_PASSWORD: password,
  ANALYTICS_WEBSITE_ID: id,
  SHOP_HOST: domain,
} = process.env;

async function call(path, body, token) {
  return fetch(`http://127.0.0.1:3000/api${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body && JSON.stringify(body),
  });
}

async function signIn(secret) {
  const answer = await call("/auth/login", {
    username: "admin",
    password: secret,
  });
  return answer.ok ? (await answer.json()).token : undefined;
}

async function expectOk(answer, what) {
  if (!answer.ok) throw new Error(`Umami did not ${what}: ${answer.status}`);
}

let token = await signIn(password);
if (!token) {
  token = await signIn("umami");
  if (!token)
    throw new Error("Neither its first password nor ours opens Umami.");
  const change = { currentPassword: "umami", newPassword: password };
  await expectOk(
    await call("/me/password", change, token),
    "take the new password",
  );
  token = await signIn(password);
}
if (await signIn("umami"))
  throw new Error("Umami still takes the password that everybody knows.");

// An unknown number is answered with 200 and null.
const known = await call(`/websites/${id}`, undefined, token);
if (!known.ok || !(await known.json())?.id) {
  await expectOk(
    await call("/websites", { id, name: "shop", domain }, token),
    "add the shop",
  );
}
console.log("The counter of visits is ready.");
