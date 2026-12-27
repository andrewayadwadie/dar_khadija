# Quickstart: Admin authentication, roles and audit log

Run every command from the repository root. First finish the one-time setup in [001's quickstart](../001-foundation/quickstart.md), including the two `Seed` secrets.

Do the checks in the dashboard at http://localhost:3001. It opens in Arabic; the names below are from the English version (http://localhost:3001/en). Use a second browser or a private window for the second admin, so that both stay signed in.

## Check that it works

Start `./scripts/dev.sh` on an empty database. Sign-in allows 10 tries a minute from one address, so a fast run through the list can be answered with "too many requests". Wait a minute and go on.

| # | Story | Do this | Expect |
|---|---|---|---|
| 1 | 1 | Open `/en/settings/admins` without a session | The sign-in page. After signing in with the `Seed` email and password, the admins page opens |
| 2 | 1 | Reload the page | She stays signed in |
| 3 | 1 | Sign in 5 times with an email that has no account, then once more | "Email or password is incorrect", then "Sign-in is paused for now" with a countdown from 15 minutes. Another email can still sign in meanwhile. `admin reset-password` unlocks a real account at once |
| 4 | 2 | As the Owner: Admins → Add admin, role Orders staff. Copy the temporary password | The new account is in the table with "Must change password" |
| 5 | 2 | Sign in as the new admin in the second browser | "Choose a new password". After saving one, the dashboard opens with only the sections of her role |
| 6 | 2 | As the new admin, open `/en/settings/admins` by its address | "You don't have access to this page" |
| 7 | 2 | As the Owner, edit your own account | While you are the only Owner, the role and "Account is active" cannot be changed |
| 8 | 3 | As the Owner, turn on "Require two-step verification for every admin" | Refused: set up your own first |
| 9 | 3 | Profile → Turn on. Scan the code, enter the first 6 digits | 10 recovery codes, shown once. "Finish" works after ticking that they are saved |
| 10 | 3 | Sign out and in again with a code from the app, then again with a recovery code | Both work. The same recovery code is refused a second time, and the profile shows "9 of 10 recovery codes left" and "On since" today |
| 11 | 3 | Repeat step 8, then sign out and in as the new admin | The setup page comes before the dashboard. Finish it, then turn the rule off again as the Owner |
| 12 | 2 | As the Owner, use "More actions" for the new admin: Reset password, then Turn off two-step verification | Each ends her session. The next sign-in asks for a new password, and for no code |
| 13 | 4 | As the Owner, open Audit log, then filter by admin, item type and dates | Every step above with who, when (Cairo time) and the IP address, and old and new values for changes. No password, code or token. The filters are in the address |
| 14 | 5 | Profile: change your name, language and theme, then sign in on another browser | The name, language and theme are the same there |
| 15 | 5 | Profile: change your password | "Last changed" is today, and the other browser is signed out at its next request |
| 16 | 2 | As the Owner, edit the new admin and switch "Account is active" off | Her open dashboard goes to the sign-in page at its next request |

The same calls can be made in the API reference at https://localhost:7001/scalar: copy the `accessToken` from a sign-in into its "Authentication" field.

The browser tests cover these checks too: see "The dashboard's sign-in tests" in [001's quickstart](../001-foundation/quickstart.md).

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
| `API_PROXY_TARGET` | Leave it empty when building the dashboard. Since 016 the browser may call only the dashboard's own address, so the proxy in front hands `/api/v1` to the API |
| `IMAGES_ADDRESS` | Where the uploaded pictures are, when starting the dashboard (016). Without it the browser shows none of them |
| `Admin__AllowedNetworks__0`, `__1`… | Only these networks may use the dashboard (016), such as `41.0.0.0/24`, or `41.0.0.1/32` for one address. Empty: everybody. A wrong entry stops the start |

Do not set `Seed__OwnerPassword` in production: run `admin create-owner` once and type the password.
