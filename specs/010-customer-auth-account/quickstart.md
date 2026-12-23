# Customer accounts

## Set up

Follow the [foundation setup](../001-foundation/quickstart.md). There are three migrations (`Customers`, `CustomerLists`, `CustomerAddresses`); in development the API applies them when it starts.

Nothing is sent on your machine. The code appears in the API's console:

```
WhatsApp to +201012345678: the code is 482913
```

| Setting                                                 | Meaning                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Auth:OtpKey`                                           | `openssl rand -base64 32`, another one than the two keys of [002](../002-admin-auth-rbac/quickstart.md). It hashes the codes, and the phones in names of Redis keys. Replacing it ends the codes that are on their way and starts the counts of sent codes again; nobody is signed out |
| `WhatsApp:PhoneNumberId`, `WhatsApp:AccessToken`        | The id that Meta gives the shop's number (not the number itself) and a permanent token of a system user                                                                                                                                                                                |
| `WhatsApp:ApiVersion`                                   | `v26.0`. Meta ends each version about two years after its release                                                                                                                                                                                                                      |
| `WhatsApp:OtpTemplate`, `WhatsApp:PhoneChangedTemplate` | The names of the two approved templates                                                                                                                                                                                                                                                |
| `Otp:SendsPerHour`                                      | The most codes the whole shop sends in an hour, 300 by default. From two thirds on, only phones with an account and signed-in customers get one                                                                                                                                        |

Outside development the API refuses to start without `Auth:OtpKey` or one of the `WhatsApp:*` settings.

For browser tests only: `Otp:FixedCode` is a code the tests know (the API refuses it outside development), and `Otp:SendsPerPhone`, `Otp:SendsPerAddress` and `Otp:AttemptsPer10Minutes` raise the limits. The 60 seconds between two codes to one phone cannot be shortened, so some tests wait for a real minute.

## Before launch

- [ ] Meta Business verification, and a WhatsApp number for the shop.
- [ ] Two approved templates, each in the languages `ar` and `en` exactly: an authentication template with a copy-code button, and a utility template without variables that says the number was changed and how to reach the shop.
- [ ] `Auth:OtpKey` and the `WhatsApp:*` settings on the server. Check the current API version with Meta: its examples showed v27.0 on 23 Dec 2026.
- [ ] The terms and the privacy policy published (003). While neither is, she registers without agreeing to anything.
- [ ] `ForwardedHeaders:TrustedNetworks` ([009](../009-favorites-cart/quickstart.md)). Without it the whole shop counts as one address and gets 30 codes an hour.
- [ ] SC-001 and SC-002 measured, as below.

## Try each story

1. **Register (US1).** As a guest put a piece in the bag, then choose **تسجيل الدخول** in the header or menu. Type a mobile number, press **أرسلي الرمز** and take the code from the API's console. Type a wrong code first: it says how many tries are left. Reload: the code step is still there. The right code leads to **أكملي بياناتكِ**. With a birth date less than 13 years ago she is told the minimum age. Afterwards she is back where she started and the bag is as it was.
2. **Lists follow her (US1a).** In a private window add two pieces as a guest and sign in with the same phone. Both windows now show one bag with the sum. Log out: the bag is empty.
3. **Come back (US2).** Close the browser and open the shop: she is still signed in. Delete the cookie `dk_access` and add a piece: it still goes to her own bag.
4. **Her details and phone (US3).** Under **حسابي** change the name, then **غيّري الرقم**. The code goes to the new number, the console shows the alert to the old one, and the other window has to sign in again.
5. **Addresses (US3).** Switch on two governorates in the shipping settings and add an address in each. The first is the default. Switch one off: its address stays and says so.
6. **Delete the account (US3).** **احذفي الحساب** explains what is erased, sends a code and asks once more. The same number then registers as a new customer.
7. **Orders and favourites (US4).** Orders is empty until 011. Favourites is the same list as behind the heart.

## Automated checks

On a disposable database, with the API's settings of [009](../009-favorites-cart/quickstart.md#automated-checks) and `Otp__FixedCode=482913 Otp__SendsPerAddress=1000 Otp__SendsPerHour=10000 Otp__AttemptsPer10Minutes=1000`:

```sh
dotnet test --project backend/tests/DarKhadija.Domain.Tests
dotnet test --project backend/tests/DarKhadija.Api.IntegrationTests
pnpm -C frontend test
pnpm -C frontend e2e --project=dashboard-api storefront-login storefront-account storefront-a11y storefront-motion
```

The speed test is skipped in the normal run. Run it alone:

```sh
CUSTOMER_SPEED=1 dotnet test --project backend/tests/DarKhadija.Api.IntegrationTests --filter-class "*CustomerSpeedTests" --output Detailed
```

## Speed (T047, 23 Dec 2026)

20,000 products, one request at a time through the API, 20 customers. SQL Server 2025 and Redis ran in containers with 3.8 GB together. The laptop was on mains power. The whole request is timed, not only the merge. These are the numbers of the final code, after the security fixes.

| Request                                                               | Limit (p95) | Median |   p95 | Slowest |
| --------------------------------------------------------------------- | ----------: | -----: | ----: | ------: |
| Registering with a guest bag of 30 lines and 200 favourites (SC-002a) |      300 ms |  23 ms | 65 ms |  195 ms |
| Signing in, the same lists joined with those of the account (SC-002a) |      300 ms |  15 ms | 41 ms |   49 ms |
| Signing in with nothing to merge                                      |        none |   6 ms | 15 ms |   16 ms |
| One more piece, 30 lines in a customer's bag (SC-001 of 009)          |      150 ms |   7 ms | 24 ms |   40 ms |
| Reading a customer's bag of 30 lines                                  |        none |   6 ms | 19 ms |   78 ms |

On battery in low-power mode the p95 stayed under 70 ms everywhere. There the first registration after a start, when the queries are prepared, took 385 ms: the only request over 300 ms.

A guest's bag was measured again as well, because its test now shares its helpers with this one: adding a piece with 30 lines in the bag has a p95 of 3 ms.

## Measured by hand before launch

- **SC-001, 90% of codes arrive within 10 s.** With the real WhatsApp account, ask for 20 codes over a day: phones on different networks, some on mobile data. Time each from the press to the message. At least 18 have to be there within 10 seconds. Automatic delivery reports come with 016.
- **SC-002, registering takes under 90 s.** Ask five people who have not seen the page to register on their own phone. Time each from the first digit of the number until she is signed in. The middle time has to be under 90 seconds. Note where anyone hesitates.

## Page scripts (T049, 23 Dec 2026)

The gzipped scripts named in each page's HTML (1 KB = 1,024 bytes, without the one that only old browsers load). The budget is 265 KB. "Before" is the end of 009.

| Page                        |   Before |    After |  Added |
| --------------------------- | -------: | -------: | -----: |
| Home                        | 251.8 KB | 253.2 KB | 1.4 KB |
| Category, new, best sellers | 257.5 KB | 259.0 KB | 1.5 KB |
| Product                     | 262.6 KB | 264.0 KB | 1.4 KB |
| Search                      | 258.3 KB | 259.8 KB | 1.5 KB |
| Bag                         | 234.1 KB | 235.5 KB | 1.4 KB |
| Favourites                  | 247.6 KB | 249.1 KB | 1.5 KB |
| Sign-in                     |          | 250.8 KB |        |
| Account: details            |          | 252.8 KB |        |
| Account: orders             |          | 232.3 KB |        |
| Account: favourites         |          | 251.3 KB |        |
| Account: addresses          |          | 252.5 KB |        |

**The product page has 1.0 KB left.** The next feature that adds to it has to take something out first.

## Found by the last checks (T048 and T051)

Accessibility was checked with axe and the keyboard at 320, 390, 768, 1024, 1280 and 1440 px, in Arabic and English, light and dark: every step of the sign-in with its errors, a used-up timer and an expired code, and every account page with its forms, dialog and empty states. Motion and layout shift were checked at 390 and 1440 px. Nothing shifts. Two faults came up and are fixed:

- On a phone, Tab could reach a link of the account's row while part of it was still outside the screen. The row now moves the link into view.
- The account's row moved the whole page to itself when it started, not only its links. CI found it in the gallery, where a click then missed its button; on an account page a reload further down could jump back up. It now moves only sideways, and a gallery test checks that no component moves the page.

A security review of the branch, by a reviewer who had not written it, found no vulnerability. Two small things it noticed are fixed, with tests:

- Another site could sign her out: its form reached `/auth/logout` without her cookies, but the answer still deleted them. The API now deletes them only when the request brought one.
- A save that waited while she deleted her account could leave a line or a favourite on the erased account.

It also noted choices that stay as they are:

- Changing the phone needs no code to the old number (FR-006), so someone who holds her unlocked phone can move the account. The old number gets an alert.
- Within 30 seconds an old refresh token still works, so that two tabs can renew at once.
- Names and addresses may hold characters that reverse the reading direction. The shop isolates them with `<bdi>`; the screens of 011 and 015 have to do the same.

## The full run (T051, 23 Dec 2026)

| Suite                                                  | Result                                      |
| ------------------------------------------------------ | ------------------------------------------- |
| Backend (domain, application, architecture, API)       | 1,666 passed, the 3 speed tests are skipped |
| The speed tests of the customers and of the bag, alone | 2 passed                                    |
| Frontend unit tests                                    | 1,427 passed                                |
| Browser tests with the API                             | 169 passed                                  |
| Browser tests of the shells and pages without its data | 106 passed                                  |
| Component gallery, with the 12 checks added after CI   | 72 passed                                   |

One of the 1,666 passed only on a second run: `Saving_the_order_of_100_products_takes_under_a_second` took 1.7 s while other tests ran beside it. Its class passed when it ran alone, as in 009.

The browser tests ran in two halves at the same time, each with its own API, database and pair of apps. One half took 20 minutes, the other 10. `storefront-shell` and `storefront-favorites` must not run side by side on one API.
