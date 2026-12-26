# Contact messages

## Set up

Follow the [reviews setup](../013-reviews-moderation/quickstart.md). There is one migration (`ContactMessages`: messages, how their emails went, and the outbox); in development the API applies it when it starts. New package: MailKit 5.2.

In development nothing else has to be set: `docker compose up -d --wait` also starts the test mailbox, and without `Turnstile:SecretKey` a stand-in takes the place of Cloudflare. Outside development the API does not start until the settings without a default are there.

| Setting of the API                                       | Default | Meaning                                                                                  |
| -------------------------------------------------------- | ------: | ---------------------------------------------------------------------------------------- |
| `Email:Host`, `Port`, `Security`                         |       – | The mail server; `Security` is `StartTls` or `Tls`. `None` works only in development     |
| `Email:UserName`, `Password`                             |       – | Secrets                                                                                  |
| `Email:From`                                             |       – | The sender, such as `Dar Khadija <shop@example.com>`                                     |
| `Dashboard:Address`                                      |       – | The https address of the dashboard, for the link in the email                            |
| `Turnstile:SecretKey`                                    |       – | Secret. Cloudflare's test keys are refused everywhere                                    |
| `Contact:SendsPerVisitorPerHour`, `SendsPerPhonePerHour` |       3 | How many messages one visitor, or one phone number, can send                             |
| `Contact:SendsPerAddressPerHour`                         |      30 | The same for one network address, whoever sends                                          |
| `Contact:UncheckedPerVisitorPerHour`                     |       1 | Messages whose check could not run                                                       |
| `Contact:UncheckedPerAddressPerHour`                     |       5 | The same for one network address                                                         |

The storefront needs `TURNSTILE_SITE_KEY`, both when it is built and when it starts. Without it the form works, and every message arrives as "not checked".

## Before launch

What Andrew arranges:

- [ ] An email account with a sending address of the shop's domain, with SPF and DKIM set, or the emails land in the junk folder.
- [ ] A Turnstile widget in mode "Managed" for the shop's domain. It gives the site key and the secret key.
- [ ] One sentence in the privacy page: messages are kept for up to 12 months after they are closed, and Cloudflare checks the form.
- [ ] The brand email in **الإعدادات › التواصل**. Messages sent before it is set are never emailed later.

What the release needs:

- [ ] Phases 1 to 7 go out together, the API first, then the storefront.
- [ ] `ForwardedHeaders:TrustedNetworks` ([009](../009-favorites-cart/quickstart.md)). Without it the whole shop counts as one network address and shares 30 messages an hour.
- [ ] After the release: send one message from a phone. The email comes within 2 minutes (SC-001), and the inbox does not say "not checked".

## The test mailbox

Every email of the API lands in Mailpit and none leaves the machine. Read them at http://localhost:8025; they are gone when it stops. As JSON, for a script:

```sh
curl "http://localhost:8025/api/v1/search?query=%22201012345678%22"
curl "http://localhost:8025/api/v1/message/latest"
```

To see what happens while emails fail, stop it with `docker compose stop mailpit`, send a message and start it again. She gets the same confirmation, the message is in the inbox at once, and the email goes out about a minute later. After an hour without it the inbox shows the warning.

## Try each story

1. **Send a message (US1).** Open `/ar/contact`: every detail from the settings is there, and what is not set is left out. Press **إرسال الرسالة** on the empty form: each reason stands at its field, and the first one has the focus. Fill it in and send it: the confirmation takes its place, and the email is in the test mailbox a few seconds later, in Arabic, with a link to answer on WhatsApp and one to the dashboard. A signed-in customer finds her name and phone filled in.
2. **Handle it (US2).** The menu shows the number of new messages beside **الرسائل**. Search by phone, open the message and press **الرد على واتساب**: WhatsApp opens with a greeting in her language, and the message is **قيد المتابعة** with your name. A second admin who opens it reads who has it. Mark one as **مزعجة**: it leaves the list and the number, and **ليست رسالة مزعجة** brings it back as new.
3. **Keep spam out (US3).** Block `challenges.cloudflare.com` in the browser and send a message: it arrives with **لم يتم التحقق**, and a second one within the hour is refused with the waiting time and a WhatsApp button.

## Automated checks

On a disposable database, with the API's settings of [013](../013-reviews-moderation/quickstart.md#automated-checks), the test mailbox, and `Contact__SendsPerVisitorPerHour=1000`, `Contact__SendsPerPhonePerHour=1000`, `Contact__SendsPerAddressPerHour=100000`, `Contact__UncheckedPerVisitorPerHour=1000`, `Contact__UncheckedPerAddressPerHour=100000`. Build and start the storefront with `TURNSTILE_SITE_KEY=1x00000000000000000000AA`.

```sh
dotnet test --project backend/tests/DarKhadija.Domain.Tests
dotnet test --project backend/tests/DarKhadija.Application.Tests
dotnet test --project backend/tests/DarKhadija.Api.IntegrationTests
pnpm -C frontend test
pnpm -C frontend e2e --project=dashboard-api storefront-contact dashboard-messages storefront-a11y storefront-motion
```

No test needs Cloudflare: the browser tests put another script in the place of Turnstile's (`e2e/support/turnstile.ts`), and the API's stand-in for development knows its token. A mailbox on another port is named with `MAILPIT_WEB_PORT`.

## Times and page weight (T046 and T047, 26 Dec 2026)

**Emails (SC-001).** The browser tests sent 52 messages while three copies of the shop ran at the same time. The server saved each one and handed its email to the test mailbox after 2.5 seconds on average, 5.2 at most. The limit is 2 minutes. How long a real mail provider takes can only be seen after the release.

**Lighthouse** 13.9.1 with Chrome 159, mobile, on `/ar/contact` and `/en/contact`, three runs each, with `SITE_URL` set: 100 for performance, accessibility, best practices and SEO in all six. The largest text is there after 0.9 s and nothing moves (CLS 0). The laptop was in low-power mode. A physical phone on 4G was unavailable.

**Page scripts**, counted as in [013](../013-reviews-moderation/quickstart.md#page-scripts-t050-and-t055-25-dec-2026). The budget is 265 KB. "Before" is the end of 013.

| Page                  |   Before |    After |
| --------------------- | -------: | -------: |
| `/contact`            |          | 239.1 KB |
| Home                  | 254.3 KB | 254.1 KB |
| `/reviews`            | 245.3 KB | 245.1 KB |
| New, best sellers     | 258.4 KB | 258.2 KB |
| Product               | 264.0 KB | 263.8 KB |
| Search                | 259.2 KB | 259.0 KB |
| Bag                   | 237.7 KB | 237.5 KB |
| Favourites            | 248.4 KB | 248.2 KB |
| Sign-in               | 250.0 KB | 249.8 KB |

Turnstile's own script is not in the 239.1 KB: it comes from Cloudflare, only on `/contact`, after she touches the form. The checkout and the account pages were not measured again. **The product page still has only 1.2 KB left.**

## Measured by hand before launch

- **SC-003, a message found and answered in under 20 seconds.** Give one person of the shop a phone number. Time it from opening **الرسائل** until WhatsApp is open with the greeting.

## Found by the last checks (T046 and T047)

Accessibility was checked with axe and the keyboard in Arabic and English, light and dark, at six widths from 320 to 1440 px: the contact page empty, refused, with the box to tick, sent, and filled in for a signed-in customer; the inbox and one message. Four faults came up and are fixed:

- **Contact page on phones:** when the confirmation took the place of the form and the answer took longer than half a second, the footer jumped up into view. The page now stays at least as high as the screen.
- **Contact page below 348 px:** Cloudflare's box stood 12 px outside the fields.
- **Inbox:** the link of a row showed the phone but did not say it to a screen reader. The phone now stands beside the link.
- **One message at 320 px:** the alert "somebody changed it" made the page 15 px too wide. In every `Alert`, an action now goes below the words when there is too little room.

Two tests of other features were wrong and are corrected:

- The two that count the queries of the home page and of the product list also counted those of the outbox job, which looks every 5 seconds. They now use `WithoutOutboxJob()`.
- The one for the two-factor rule (002) pressed the switch before it was loaded.

## The full run (T047, 26 Dec 2026)

| Suite                                                                       | Result                                                     |
| --------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Backend (domain, application, architecture, API)                            | 2,647 passed, 6 failed¹, the 6 speed tests are skipped     |
| Frontend unit tests                                                         | 2,027 passed                                               |
| Browser tests, all parts of CI                                              | 351 passed, 3 failed¹, the 72 of the gallery are skipped   |
| Component gallery, with its own build                                       | 72 passed, 8 skipped (they are for a build without it)     |

¹ Every one passes now:

- **Backend:** two were the tests that counted the job's queries. The other four ran out of time with several parts running at once: three of the contact settings, and the one that wants the email within 10 seconds. They were repeated on a quieter machine. The whole suite was not run a second time.
- **Browser:** one was the two-factor test. The other two failed under the same load and passed when repeated: finding a message by its phone, and the sign-in shifting nothing. The part `contact` then passed as a whole (19 of 19) with the last change.

The browser tests ran in the installed Chrome 159, because Playwright's own browser had disappeared from the laptop's cache. CI uses Playwright's. To put it back: `pnpm -C frontend exec playwright install --only-shell chromium`.

**CI.** There is one more backend part, `contact-shopping` (contact, outbox, bag), taken out of `rest`, which had 8.5 minutes of tests before 014. The browser part `contact` also has the accessibility tests of `/contact`; it took 3.8 minutes here, and 6.4 with three parts at once. In the last two runs before 014 every job took 4 to 11 of its 15 minutes. The new parts have not run on GitHub yet.
