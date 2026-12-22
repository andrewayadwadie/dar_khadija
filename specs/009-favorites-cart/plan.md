# Implementation Plan: Favourites and cart (guest)

**Branch**: `009-favorites-cart` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

## Summary
A visitor's first add or heart gives her a `guest_id` cookie; her bag and favourites live in Redis under that id for 30 days. The server owns both lists: it checks stock on every write and prices the bag on every read. The storefront's `ShopStore` keeps its interface and gets a server adapter in place of `localShopStore`, so cards, the product page and the header hardly change. New: the bag drawer, `/cart` and `/favorites`.

Revised 2026-12-22 after clarify and against the code of 004 to 008: account storage and the merge moved to 010; `validate-add` goes away because the add itself now checks; no Zustand, because `ShopStore` already holds the counts; the cookie keeps the name the docs use (`guest_id`, not `dk_gid`).

## Technical Context
**Primary Dependencies**: StackExchange.Redis (already used by `ChallengeStore` and `NewsletterRateLimit`), EF Core for prices and stock; frontend: TanStack Query. No new package.
**Storage**: Redis only. No migration.
**Performance Goals**: add p95 < 150 ms at the API (SC-001)
**Constraints**: page scripts stay under 265 KB gz (the product page is at 261.7), so the drawer and the bag view load on first use; no stock number in public answers beyond the low-stock count and a reduced line (spec Clarifications)

## Constitution Check
I (pricing, limits and shipping estimate are Domain code) ✓ · II (OpenAPI, generated client, favourites paged) ✓ · V (exception for the drawer, `/cart` and `/favorites`, spec Assumptions) ✓ · VII (the client never sends a price; every read re-prices) ✓ · VIII (HttpOnly cookie, limit on new guests, validators) ✓ · IX (guest lists in Redis; closes the exception that 006 and 007 recorded) ✓ · X (tests in every phase) ✓

## Project Structure
```text
backend/src/
├── Domain/Shopping/ ShopperId, CartLine, CartLimits, CartPricing, PricedCart, CartWarning, ShippingEstimate, ShoppingErrors
├── Application/Abstractions/ ICartStore, IFavoritesStore, IShopper
├── Application/Storefront/Shopping/ GetShopperState, ImportLists, AddToCart, UpdateCartLine, RemoveCartLine, GetCart, MarkCartSeen, ListFavorites, SaveFavorite, RemoveFavorite
├── Infrastructure/Shopping/ RedisCartStore, RedisFavoritesStore, NewGuestLimit
└── Api/Shopping/ GuestCookie, GuestWriteFilter; Api/Endpoints/Storefront/ CartEndpoints, FavoritesEndpoints, ShopperEndpoints
frontend/packages/ui/src/components/ CartItem (extended), OrderSummary (extended), FreeShippingProgress (new)
frontend/apps/storefront/
├── lib/shop/ shopStore.ts (extended), serverShopStore.ts, handOver.ts, ShopProvider.tsx, useCart.ts
├── components/cart/ CartLauncher, CartDrawer, CartView, CartLineRow, CartTotals
├── components/favorites/ FavoritesView, MoveToBag
└── app/[locale]/(shop)/cart/page.tsx, favorites/page.tsx
```
Removed: `ValidateProductAdd` with its endpoint and tests, `localShopStore.ts`, `validateLine.ts`.

## Data (Redis, with the instance prefix)
- `guest:{id}:cart` HASH: variantId → `quantity|priceSeen|addedAt`. `_coupon` stays reserved for 012.
- `guest:{id}:fav` ZSET: productId, scored by the time it was saved.
- Both keys expire 30 days after the last write or state read.
- A line is written by a small Lua script that also checks the number of lines, and only when the line still has the quantity the server read; otherwise the handler reads again, up to 3 times. Two adds at once therefore never lose a piece.
- `ShopperId` wraps the guest id. 010 adds the customer kind and SQL stores behind the same two interfaces.

## Contracts
Every answer is `no-store`. Without a cookie, reads answer with empty lists and create nothing.

| Method | Path | Notes |
|---|---|---|
| GET | /shopper | `{ favorites: number[], cart: [{ variantId, quantity }] }`: what the header and hearts need, asked once per page load and on focus. Extends the 30 days |
| POST | /shopper/import | `{ favorites, cart }` from the 006 browser copy → the same answer as GET. See Handover |
| GET | /cart?lang= | `{ lines: [{ variantId, productId, slug, name, image, color?, size?, unitPrice, previousUnitPrice?, quantity, previousQuantity?, maxQuantity, lineTotal, available, warnings[] }], itemsCount, subtotal, shipping: { from?, isFree }?, freeShipping: { threshold, remaining }? }`; newest line first |
| POST | /cart/items | `{ variantId, quantity }` adds that many → `{ variantId, quantity, itemsCount }`, small so that adding stays fast |
| PATCH | /cart/items/{variantId}?lang= | `{ quantity, unitPrice? }`, the line's new total → cart. It ends the line's own notices; `unitPrice` is the price the bag showed, only compared: if it is not the current one any more, `PRICE_CHANGED` stays |
| DELETE | /cart/items/{variantId}?lang= | → cart; a missing line is fine |
| POST | /cart/seen | `{ lines: [{ variantId, unitPrice, quantity }] }`, what the bag showed → 204. Ends the notices of the lines that still match the server's values; a line that has changed again keeps its notice |
| GET | /favorites?lang=&page=&pageSize= | paged `ProductCardView`, newest first, hidden products left out |
| PUT · DELETE | /favorites/{productId} | 204, repeatable |

Warnings: `PRICE_CHANGED`, `QUANTITY_REDUCED`, `OUT_OF_STOCK`, `UNAVAILABLE`. Errors: `OUT_OF_STOCK` 409 (no number), `CART_LIMIT_QUANTITY` 409 (over 10), `CART_LIMIT_LINES` 409, `FAVORITES_LIMIT` 409, `PRODUCT_NOT_FOUND` 404 (hidden product or unknown variant), `CART_LINE_NOT_FOUND` 404, `RATE_LIMITED` 429.

There is no `total`: the bag has a subtotal only (spec Clarifications). 011 adds the total with the exact fee; 012 adds the coupon.

## Design details
- **Guest identity**: `guest_id` holds 128 random bits as a Guid; HttpOnly, SameSite=Lax, Secure outside development, path `/api/v1`, 30 days, no `Domain` (the browser calls `/api/v1` on the storefront's own address). A value that is not a Guid counts as no cookie. The id is never logged.
- **New guest limit**: `GuestWriteFilter` counts a write against the address when there is no cookie or nothing is stored under its id, so invented ids do not get round it. 100 per 10 minutes per address, generous because mobile networks share addresses; a setting raises it for browser tests. The address rule of `SearchRateLimit` moves to a shared helper. The filter is only on add, save favourite and import: change, remove and seen never create a guest.
- **Behind a proxy**: ASP.NET Core believes `X-Forwarded-For` only from this machine unless told otherwise, so behind a host's proxy all shoppers would share one address and one limit. A new setting `ForwardedHeaders:TrustedNetworks` (CIDR list, empty by default) names the proxies to believe. It also repairs the newsletter and search limits. Setting it is a launch requirement (016, hosting).
- **Pricing** (`CartPricing`, Domain): lines + current products and variants + low-stock setting → priced lines, warnings, subtotal, count. A line whose product is hidden or whose variant is inactive, retired or gone is `UNAVAILABLE`; one with no stock is `OUT_OF_STOCK`; both keep their quantity, leave the subtotal and can only be removed. Fewer pieces than her quantity gives the smaller quantity with `QUANTITY_REDUCED`. 011 and 012 reuse it.
- **Reading never writes the lines.** The same warnings come back on every read until `POST /cart/seen`, sent only when there were notices and she closes the drawer or leaves `/cart`, or until she changes the line. The prices in that call are only compared, never saved or charged. She may change a line whose price moved while the bag was open, so the change carries the price she was shown and a newer one is still said. Reloading the page or closing the tab sends nothing: the notices are then simply there again. An add from a card keeps the line's `priceSeen`, so it does not end a notice. A refresh on focus therefore cannot swallow a notice she has not read.
- **Count**: the pieces of every line still in the bag, unavailable ones included until she removes them. The header reads the stored quantities from `/shopper`; once the bag has been read, it takes `itemsCount` from there, so a reduced line can differ only until the bag is opened.
- **Limits**: `BagLineQuantity` (007) stays the rule for a line: the low-stock count for a low variant, otherwise 10. `CartLimits`: 30 lines, 200 favourites.
- **Shipping**: `from` is the lowest fee among active governorates, missing when there is none; `isFree` from exactly the threshold, by the same comparison as `Governorate.ShippingFor`. An empty bag has neither shipping nor progress. Only available lines count.
- **Redis down**: writes and reads answer 503; the shop keeps browsing, the header shows no counts, the bag shows an error with a retry.

## Handover (006 browser copy)
On the first load with a `dk-shop` entry the adapter sends it to `/shopper/import` and deletes it only after a good answer. The larger of the two quantities wins, so sending it twice or from two tabs changes nothing. Lines are capped by stock and the limits; unknown, hidden and sold-out ones are dropped without a message.

## Frontend design
- `serverShopStore` keeps the `ShopStore` interface (`favourites`, `cart`, `subscribe`) and adds `cart.update`, `cart.remove` and the reason a change failed. Hearts and quantities change at once and roll back on failure; an add waits for the server, as today. Quick taps on the stepper are joined into one PATCH after 300 ms.
- `AddOutcome` gains `full` (30 lines) and `noCookies`. `navigator.cookieEnabled` is checked before a write; when false nothing is sent and the message explains (FR-010).
- `useCart(locale)`: TanStack Query, enabled while the drawer or the page shows, always fresh on open and on focus.
- Drawer: `UI/Drawer` from the inline end, opened by the header's bag icon. The icon stays a link to `/cart`, so it works without JavaScript, with a modified click and before the code has loaded; on `/cart` itself it does not open the drawer. The one primary button is "عرض الحقيبة / View bag" until 011.
- `/cart` and `/favorites`: a prebuilt frame, content read in the browser with a skeleton of the same height, not indexed. `/cart` puts the lines beside a sticky summary on desktop. Empty states lead to `/new`.
- "Move to bag" on a favourite reuses the quick-add picker, then removes the favourite once the add succeeded. A sold-out one shows "Notify me" (006).

## Testing
- Unit: pricing with every warning, limits, shipping estimate; store adapter, handover, cart components.
- Integration (Testcontainers): cookie flags and expiry, extending the 30 days, new-guest limit with invented ids and through a trusted and an untrusted proxy, two adds at once, every error code, import twice, no stock number in refusals, Redis down.
- E2E: add → drawer → change → remove → reload; favourite → move to bag; price and stock changed by an admin between visits; free-shipping progress; no cookies; Arabic, mobile and desktop.
- Speed: SC-001 measured by an opt-in test, like `SearchSpeedTests`.

## Complexity Tracking
None. The browser-storage exception recorded in 006 and 007 ends here.
