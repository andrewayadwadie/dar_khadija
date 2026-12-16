# Quickstart: Admin authentication, roles and audit log

Run every command from the repository root. First finish the one-time setup in [001's quickstart](../001-foundation/quickstart.md), including the two `Seed` secrets.

Signing in and out works in the dashboard at http://localhost:3001. The other pages are still being finished, so do their checks in the API reference at https://localhost:7001/scalar. Copy the `accessToken` from a sign-in into its "Authentication" field. The session cookie works there too.

## Check that it works

Sign-in allows 10 tries a minute from one address, so a fast run through the list can be answered with 429. Wait a minute and go on.

| # | Do this | Expect |
|---|---|---|
| 1 | Start `./scripts/dev.sh` on an empty database, then `POST /admin/auth/login` with the `Seed` email and password | `step` is `SignedIn`, with `accessToken` and the Owner's permissions |
| 2 | `POST /admin/auth/refresh` | A new `accessToken` |
| 3 | `POST /admin/auth/logout`, then call `GET /admin/auth/me` with the old token | 401 |
| 4 | Sign in with a wrong password 5 times, then with the right one | `AUTH_INVALID_CREDENTIALS` five times, then `AUTH_LOCKED` for 15 minutes, also with the right password. A wrong 2FA code since the last finished sign-in counts too. `admin reset-password` unlocks at once |
| 5 | As the Owner, `POST /admin/users` with role `OrdersStaff`, then sign in as the new admin | `step` is `NewPassword`, with a `challengeToken` and no `accessToken` |
| 6 | `POST /admin/auth/password/first` with that `challengeToken` and a new password | `SignedIn` |
| 7 | With the new admin's token, `GET /admin/users` | 403 `FORBIDDEN` |
| 8 | As the Owner, `PUT /admin/security-settings` with `requireTwoFactorForAdmins: true` | `OWNER_TWO_FACTOR_NEEDED` |
| 9 | `POST /admin/auth/2fa/setup`, add `key` to an authenticator app, then `POST /admin/auth/2fa/confirm` with its code | 10 recovery codes |
| 10 | Sign in again | `step` is `TwoFactorCode`; `POST /admin/auth/2fa` with the next code finishes it. The same code a second time is refused |
| 11 | Repeat step 8, then sign in as the admin from step 5 | `step` is `TwoFactorSetup` |
| 12 | `GET /admin/audit-log` as the Owner, with and without `category=SignIn` | Every step above, with no password, code or token in it |
| 13 | `PATCH /admin/users/{id}/active` with `isActive: false` for the admin from step 5, then use that admin's token | 401 at once |
| 14 | `PUT /admin/auth/me` with a new name and `preferredTheme: "dark"` | The profile with the new values |

## Server commands

For whoever can log in to the server. They use the API's own settings, ask for passwords, and do not start the API.

```bash
API=backend/src/DarKhadija.Api
dotnet run --project $API -- admin create-owner                     # only while there is no Owner
dotnet run --project $API -- admin reset-password --email <email>   # ends her sessions and clears a lockout; her 2FA stays on
dotnet run --project $API -- admin disable-2fa --email <email>      # ends her sessions
```

On a server, run the published program instead: `./DarKhadija.Api admin create-owner`. They end with 0 when it worked, 1 when it was refused and 2 for a wrong command. Commands other than `create-owner` leave an audit entry without an admin, because nobody was signed in.

## Production settings

The API refuses to start in production without the first two. Keep them in the host's secret store.

| Setting | Value |
|---|---|
| `Auth__SigningKey` | `openssl rand -base64 32`. Replacing it ends every access token, and the dashboard renews them by itself |
| `Auth__TwoFactorKey` | Another `openssl rand -base64 32`. **Back it up.** Without it nobody's authenticator codes can be checked, and each admin needs `admin disable-2fa` |
| `Auth__CookieDomain` | The parent domain of the API and the dashboard, for example `.example.com` |
| `Cors__AdminOrigins__0` | The dashboard's address |
| `NEXT_PUBLIC_API_URL` | The API's address, when building the dashboard. Leave `API_PROXY_TARGET` empty |

Do not set `Seed__OwnerPassword` in production: run `admin create-owner` once and type the password.
