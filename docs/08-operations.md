# Dar Khadija: the live shop

The Owner's handbook (016). It says what to rent, how the server is set up, how a new version goes live, how the shop is closed and opened, and what to do when something is wrong. No developer is needed for any of it, but one place needs a terminal: the server.

> **The repository is public.** Never write an address, a name of an account, a password or a key of the live shop into a file here, into an issue or into a chat. They belong in the two places named below: on the server, and among the secrets of GitHub.

1. [First, the lawyer](#1-first-the-lawyer)
2. [What to rent and open](#2-what-to-rent-and-open)
3. [The names of the shop](#3-the-names-of-the-shop)
4. [Setting up the server](#4-setting-up-the-server)
5. [Every setting](#5-every-setting)
6. [GitHub](#6-github)
7. [The first release and the first account](#7-the-first-release-and-the-first-account)
8. [A new version, and back to an old one](#8-a-new-version-and-back-to-an-old-one)
9. [Closing and opening](#9-closing-and-opening)
10. [Backups, and bringing the shop back](#10-backups-and-bringing-the-shop-back)
11. [When an alarm comes](#11-when-an-alarm-comes)
12. [Now and then](#12-now-and-then)
13. [The day of the opening](#13-the-day-of-the-opening)

## 1. First, the lawyer

Egypt's Personal Data Protection Law (151/2020) treats data that is stored outside Egypt as a transfer, and a transfer needs a licence or permit of the Personal Data Protection Center. According to several law firms the time to prepare ended around 1 November 2026. **So ask before you choose the country of the server**, because moving later is work. This handbook is no legal advice. Take these questions along:

- May the server stand abroad, and what does the permit cost and take? Or does it have to stand in Egypt?
- The same for what stays abroad in any case: the backups (section 10), WhatsApp (Meta gets phones and codes), Cloudflare (pictures and the bot check), the email service (contact form).
- Does the shop itself need a licence for the data it keeps, or somebody who is responsible for data protection?
- Do the privacy page and the terms say enough? What the shop stores: name, phone, optional email and birth date, addresses, orders, reviews, messages of the contact form (deleted after 12 months), numbers for "Notify me". Visits are counted without cookies and without keeping an address. The shop can block an account. A customer can delete hers.
- What the law on consumer protection asks of returns, prices and the name of the seller on the page.

## 2. What to rent and open

Open every account with an email address that belongs to the shop, switch on two-factor sign-in, and keep the passwords in a password manager.

| What | What to look for | Needed for |
|---|---|---|
| **A server** | Ubuntu 24.04 LTS or 26.04 LTS, **x86** (Intel or AMD, not ARM), **4 cores in one processor**, 16 GB of memory, 80 GB of disk or more, a fixed address. Some providers show each core as a processor of its own; then SQL Server Express uses only one of them. Ask for "1 socket, 4 cores". `setup.sh` checks it and says so, so rent by the hour or month first. | everything |
| **A domain** | Any registrar. Its names have to be managed at Cloudflare, or the pictures cannot have an address of their own. | the addresses |
| **Cloudflare** (free) | Add the domain and set its two name servers at the registrar. | names, pictures, bot check |
| **R2** (in Cloudflare) | One bucket for the pictures. Settings, Custom Domains: `images.<domain>`. The free `r2.dev` address is not made for a live shop. A token with *Object Read & Write* for this one bucket. | pictures of products |
| **Turnstile** (in Cloudflare) | One widget for the shop's address, mode *Managed*. It gives a site key and a secret key. | the contact form |
| **Email** | A service that sends through SMTP with a name and a password, port 587 or 465. Enter the records it asks for (SPF, DKIM, DMARC) at Cloudflare, or the emails land in spam. | messages of the contact form, alarms, codes before the opening |
| **A bucket for backups** | Anything that speaks S3, **at another company** than the server, so that one lost account does not take both. A key for this one bucket. If it can keep deleted files for 30 days (versioning), switch that on: then nobody who breaks into the server can destroy the backups. | section 10 |
| **A check from outside** | Any service that opens `https://<shop>/health` every 5 minutes and writes or calls when the answer is not 200. The server cannot tell you itself that it is off. It works while the shop is closed too. | alarms |
| **Meta** | The WhatsApp Business account and its approved messages, whose texts are ready to copy in [design/016](design/016/README.md). It may come last: until then all codes and messages go to a mailbox of the shop. | the opening |

## 3. The names of the shop

At Cloudflare, under DNS. Every entry is of type A and leads to the address of the server (and one of type AAAA if it has an IPv6 address). Leave the cloud **grey** ("DNS only") at first.

| Name | Example | Setting |
|---|---|---|
| the shop | `darkhadija.example` | `SHOP_HOST` |
| the shop with www | `www.darkhadija.example` | none, it leads to the shop |
| the dashboard | `admin.darkhadija.example` | `ADMIN_HOST` |
| visits | `visits.darkhadija.example` | `VISITS_HOST` |
| errors | `errors.darkhadija.example` | `ERRORS_HOST` |

The certificates come by themselves and renew themselves (Let's Encrypt). For that the names have to lead to the server **before** it is set up, and ports 80 and 443 have to be open at the provider too.

An orange cloud puts Cloudflare in front of the server. It takes attacks off it and brings pages to Egypt faster, but every visitor then seems to come from Cloudflare until the server knows its networks. So in this order: write all networks from <https://www.cloudflare.com/ips> into `CLOUDFLARE_NETWORKS`, run `setup.sh` again, set the encryption at Cloudflare to **Full (strict)**, then switch on the cloud.

## 4. Setting up the server

Everything here happens in the terminal of the server, as root: `ssh root@<address>`. Your own key has to be on it already, because the setup switches off signing in with passwords. If it is not: `ssh-copy-id root@<address>` from your computer.

1. Fetch the scripts:

   ```bash
   git clone https://github.com/andrewayadwadie/dar_khadija.git /opt/dar-khadija
   ```

2. Set it up. It installs Docker and the firewall and stops when it needs you:

   ```bash
   /opt/dar-khadija/infra/scripts/setup.sh
   ```

3. Fill in the settings. Each has a sentence, and section 5 says where its value comes from. Save with Ctrl+O, leave with Ctrl+X:

   ```bash
   nano /etc/dar-khadija/shop.env
   ```

4. Run step 2 again. It asks for two passwords that people will type: the one of the closed shop, and the one in front of visits and errors. The user name for both is `khadija`. Then it starts the databases, Caddy and the two tools.

5. It ends with a list for GitHub and with this: **copy these five settings into your password manager now** (`BACKUP_REGION` may be empty). They open the backups. When the server is lost and you do not have them, everything is lost.

   ```bash
   grep -hE '^BACKUP_(REPOSITORY|REGION|ACCESS_KEY|SECRET_KEY|PASSWORD)=' /etc/dar-khadija/shop.env /etc/dar-khadija/secrets.env
   ```

It can run again at any time and changes only what is different. When it changes Caddy or a database, the shop is away for up to a minute, so do that at a quiet hour.

What it does to the machine: time of Cairo; security updates by themselves, with a restart at 5 in the morning when one needs it; SSH with keys only; a firewall that lets in SSH, 80 and 443 and nothing else, also not to a container; a user `deploy`, whose key can only release, open and close; hourly and nightly backups and a weekly restore test.

## 5. Every setting

Three files in `/etc/dar-khadija`, readable only by root. They are part of every backup.

- **`shop.env`**: what you fill in.
- **`secrets.env`**: passwords that nobody has to know. The server made them up. You need three of them: `BACKUP_PASSWORD` (step 5 above), `UMAMI_ADMIN_PASSWORD` and `GLITCHTIP_ADMIN_PASSWORD` (to sign in to the two tools).
- **`api.env`**: rare ones, empty at first, such as networks that may use the dashboard.

A change in `shop.env` takes effect with the next release, or at once by releasing the same commit again (section 8). A change of a name (`…_HOST`), of `CLOUDFLARE_NETWORKS` or of anything about email needs `setup.sh` too.

| Setting | Where it comes from |
|---|---|
| `SHOP_HOST`, `ADMIN_HOST`, `VISITS_HOST`, `ERRORS_HOST` | section 3, without `https://` |
| `ACME_EMAIL` | your address. Let's Encrypt writes to it when a certificate is about to end. |
| `CLOUDFLARE_NETWORKS` | empty while the cloud is grey, see section 3 |
| `IMAGES` | `ghcr.io/andrewayadwadie/dar_khadija` |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_SECURITY`, `EMAIL_USER`, `EMAIL_PASSWORD` | the email service. 587 goes with `StartTls`, 465 with `Tls`. |
| `EMAIL_FROM` | `Dar Khadija <…>` with an address that the service may send for |
| `ALERT_EMAIL` | who gets the alarms. Also the name to sign in with at the errors. Choose it before the first setup. |
| `PICTURES_ADDRESS` | `https://images.<domain>`, the custom domain of the R2 bucket, without `/` at the end |
| `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY`, `R2_SECRET_KEY` | R2: the S3 address of the account, the name of the bucket, the token |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | the Turnstile widget. The API refuses to start with one of Cloudflare's keys for tests. |
| `WHATSAPP_MODE` | `Mailbox` until Meta is ready, then `Meta` |
| `WHATSAPP_MAILBOX` | the address that gets every code and message instead of the customers, while the mode is `Mailbox` |
| `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_OTP_TEMPLATE`, `WHATSAPP_PHONE_CHANGED_TEMPLATE`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` | Meta, for the mode `Meta`. The last one is a word of your own. |
| `BACKUP_REPOSITORY`, `BACKUP_REGION`, `BACKUP_ACCESS_KEY`, `BACKUP_SECRET_KEY` | the bucket for backups: `s3:https://<address>/<bucket>`, its region when the provider names one, and its key |

Never change in `secrets.env`: `AUTH_TWO_FACTOR_KEY` (every admin would lose her two-factor sign-in), `BACKUP_PASSWORD` (it would not open the old backups) and the passwords of the databases.

## 6. GitHub

In the settings of the repository:

1. **Environments → New environment → `production`.** Under *Deployment branches and tags* allow only `main`, so that no other branch can read the secrets.
2. **Its secrets.** What you type here cannot be read again by anybody:

   | Secret | Value |
   |---|---|
   | `SERVER_HOST` | the address of the server |
   | `SERVER_KEY` | the whole text of `/etc/dar-khadija/deploy-key`, with its first and last line |
   | `SERVER_KNOWN_HOSTS` | the line that `setup.sh` showed at its end, beginning with the same address as `SERVER_HOST` |
   | `SHOP_HOST`, `PICTURES_ADDRESS`, `TURNSTILE_SITE_KEY` | the same as in `shop.env`. They are built into the pages, so a change needs a new commit to be released. |

3. **Advanced Security**: switch on *Dependabot alerts*, *Secret scanning* and *Push protection*. The last one stops a key before it reaches the public repository.
4. **Branches or Rulesets**: `main` only through a pull request whose checks have passed.

The images of the shop lie under *Packages* and are private at first. Leave them so.

## 7. The first release and the first account

1. GitHub → **Actions → Release → Run workflow**, branch `main`, commit empty.
2. Create the Owner's account. It asks for email, name and password, on the server:

   ```bash
   docker exec -it dk-api-blue dotnet DarKhadija.Api.dll admin create-owner
   ```

3. Open the dashboard, sign in and set up two-factor sign-in at once. The other admins are invited there.
4. Open the shop with the user `khadija` and the password of the closed shop. Until the opening this is also what you give to people who help with testing.

## 8. A new version, and back to an old one

**A new version**: merge it into `main`, wait until its checks are green, then Actions → **Release** → Run workflow. Shoppers notice nothing: the new copy starts beside the old one, is filled with pages and takes over only when it works. When anything fails, the old one simply goes on, and the log says at which of the five steps it stopped.

**Back**: the same, with the 40 characters of the older commit (on GitHub: Commits, the copy button beside it). The data stays as it is.

**Without GitHub**, or to read changed settings afresh, on the server:

```bash
/opt/dar-khadija/infra/scripts/release.sh $(cat /var/lib/dar-khadija/live-release)
```

When the log says **"Something about … has changed with this release. Run setup.sh again at a quiet hour"**, a new version of Caddy or a database came along. The shop works without it. Run `setup.sh` on the server at night.

## 9. Closing and opening

Actions → **Open or close the shop**, or on the server:

```bash
/opt/dar-khadija/infra/scripts/shop.sh close
```

```bash
/opt/dar-khadija/infra/scripts/shop.sh open
```

- **Closed**: every page asks for the shared password, and search engines see nothing. The dashboard goes on. So do Meta's reports and the check from outside.
- **Opening is refused** while codes and messages still go to the mailbox, pictures lie on the server, or the privacy page or the terms are not published. It says which.
- A new password: `shop.sh password shop`, or `shop.sh password tools` for the one in front of visits and errors.

## 10. Backups, and bringing the shop back

Every hour what has changed, every night at 03:30 everything, encrypted, away from the server. 24 hours and 14 days are kept. At worst one hour of orders is lost. Every Sunday at 4 the newest one is restored for a test into a database of its own.

**The pictures are not in it.** They lie in the R2 bucket, and Cloudflare keeps them safe against broken disks, but not against somebody who deletes them.

**On a new server**, when the old one is lost:

1. Rent it and let the names lead to it (section 3).
2. Steps 1 and 2 of section 4. It stops because the settings are empty. Do **not** fill them in.
3. Bring everything back. It asks for the five settings from your password manager:

   ```bash
   /opt/dar-khadija/infra/scripts/restore.sh
   ```

4. Run `setup.sh` once more, for the timers and the key of the workflows.
5. Put the new `SERVER_HOST`, `SERVER_KEY` and `SERVER_KNOWN_HOSTS` into GitHub, and release the commit that `restore.sh` named at its end.

What was deleted after the backup is there again, an account that a customer deleted too. With the newest one that is at most an hour.

**On the same server**, when the data was damaged: `restore.sh --list` names the backups, `restore.sh --replace <id>` brings one back. What was ordered after it is lost, so save the present state first with `backup.sh full`.

## 11. When an alarm comes

| Alarm | What it means | What to do |
|---|---|---|
| **The check from outside: the shop is down** | The server is off, has no network, or both the shop and its database are in trouble. | Open the shop yourself. If it works, wait for the next check. Between 5:00 and 5:05 in the morning it is a restart. Otherwise look at the provider's page whether the server runs, and restart it there. Then the four commands below. |
| **An email about a new problem** | An error in the shop or the dashboard, once per kind. | Open the errors (`ERRORS_HOST`) and read how often and on which page. A single one can wait. One that comes every minute after a release: go back (section 8). |
| **"Backup" is down** | No good backup for two hours. | `journalctl -u dk-backup-hourly -n 50`. Usually the bucket's key has ended or the bucket is full. Then `backup.sh hourly`. |
| **"Restore test" is down** | The last good restore test is older than 8 days. | `journalctl -u dk-drill -n 50`, then `drill.sh`. Until it works, you cannot rely on the backups, so do not wait with it. |
| **Let's Encrypt: a certificate ends** | A name does not lead to the server any more, or port 80 is closed. | Compare section 3. |
| **GitHub: a secret was found** | A key stands in the public repository. | Make a new key where it came from, first. Deleting it from the file does not help: it was public. |

Four commands that show most of what there is to see:

```bash
docker ps --all --format 'table {{.Names}}\t{{.Status}}'
```

```bash
journalctl -t dar-khadija -n 100
```

```bash
docker logs --tail 100 dk-api-$(cat /var/lib/dar-khadija/live-colour)
```

```bash
df -h / && free -m
```

None of these logs has a phone, a code or a text of a customer in it. Still, never copy them into a public issue.

**Somebody got into an account of an admin**: sign in as Owner, block the account under Admins, which ends her sessions. If it is the Owner's own: `docker exec -it dk-api-<colour> dotnet DarKhadija.Api.dll admin reset-password --email <email>` on the server.

**Somebody got into the server**: close the shop, switch the server off at the provider and set up a new one (section 10). Then make every key in section 5 new, and tell your lawyer the same day: the law sets short deadlines for reporting it.

## 12. Now and then

- **Every week**: Dependabot asks for new versions in pull requests. When the checks are green, merge and release. A new version of a database or of Caddy needs `setup.sh` afterwards.
- **Every month**: open the visits and the errors once. Look whether the disk has more than 20 GB left. Read `/var/lib/dar-khadija/drills`, where every restore test stands with its time.
- **Every six months**: bring the shop back on a machine rented for an hour, with nothing but the password manager and this handbook. Who has never done it does not know whether it works. The names keep leading to the real server, so first `export CERT_ISSUER=internal`, or Let's Encrypt refuses. **Stop when it says "The data is back"**: releasing there would send waiting messages to customers a second time, and `setup.sh` would mix its backups with the real ones. Then delete the machine.
- **SQL Server Express** holds 50 GB. A shop of this size needs years for that.
- **When somebody leaves**: block her account, give the closed shop and the two tools a new password, and take her key out of `/root/.ssh/authorized_keys`.

## 13. The day of the opening

One after the other. The day before, take the shop through everything with the password.

- [ ] The lawyer has said yes (section 1).
- [ ] Meta's account is confirmed and all five messages are approved.
- [ ] The number: one that sends through Meta's Cloud API can be used in the WhatsApp app at the same time only when it is connected to both. Decide whether the shop's own number or a second one sends.
- [ ] `WHATSAPP_MODE=Meta` and its settings are in `shop.env`, and the live commit was released once more. In Meta's settings the webhook is `https://<shop>/api/v1/webhooks/whatsapp`, with your word from `WHATSAPP_VERIFY_TOKEN`.
- [ ] A code arrives on a real phone, on more than one network. An order with that phone, and its message arrives too.
- [ ] The privacy page says that visits are counted without cookies, that the shop can block an account, and which numbers are kept for "Notify me". The terms are published.
- [ ] Prices, delivery costs, stock and the texts of the home page are the real ones.
- [ ] All test orders are cancelled and all test accounts deleted. The visits of the tests are reset (visits: Settings, Websites, the shop, Data, Reset).
- [ ] The check from outside is on, and it has reported once when you tried it.
- [ ] Last Sunday's restore test was good. `BACKUP_PASSWORD` is in the password manager.
- [ ] **Open** (section 9), and look at it on a phone without the password.
- [ ] Google's Rich Results Test with the address of a product. Search Console: add the domain and hand in `https://<shop>/sitemap.xml`.
- [ ] Share the address of a product in WhatsApp: picture and name appear.
- [ ] One real order from beginning to end, paid at the door.
- [ ] In the evening: visits, errors, messages of the contact form.
