# Implementation Plan: Favourites and cart (guest and customer)

**Branch**: `009-favorites-cart` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

## Summary
A `ShopperContext` resolves the caller as Customer (JWT) or Guest (`dk_gid` cookie). `ICartStore` / `IFavoritesStore` have two implementations: Redis (guest) and SQL (customer, with Redis read cache). Cart reads go through `CartPricingService` (Domain) which re-prices and validates stock, returning lines + warnings + totals. A merge use case runs on login (called by 010).

## Technical Context
**Primary Dependencies**: StackExchange.Redis (hashes/sets, `EXPIRE` sliding), EF Core; frontend Zustand (counts), TanStack Query (cart/favourites queries + optimistic mutations), Radix Dialog (drawer)
**Storage**: Redis `guest:{gid}:cart` HASH variantId→qty (+ field `_coupon` reserved for 012), `guest:{gid}:fav` ZSET productId→addedAt; SQL `Cart`, `CartItem`, `Favorite`

## Constitution Check
VII (server re-pricing on every read; client never sends prices) ✓ · VIII (HttpOnly cookie, rate-limit identity creation) ✓ · I (pricing rules in Domain) ✓

## Project Structure
```text
backend/src/
├── Domain/Shopping/ Cart.cs, CartItem.cs, Favorite.cs, CartLimits.cs, CartPricingService.cs, CartLineWarning.cs
├── Application/Shopping/
│   ├── Abstractions/ IShopperContext, ICartStore, IFavoritesStore
│   ├── Cart/ GetCart, AddItem, UpdateQuantity, RemoveItem, ClearCart
│   ├── Favorites/ ListFavorites, AddFavorite, RemoveFavorite, GetFavoriteIds
│   └── Merge/ MergeGuestIntoCustomer (called by 010 after login)
├── Infrastructure/Shopping/ RedisGuestCartStore, RedisGuestFavoritesStore, SqlCustomerCartStore, SqlCustomerFavoritesStore, ShopperContext (cookie issuing)
└── Api/Endpoints/Storefront/ CartEndpoints, FavoritesEndpoints
frontend/apps/storefront/
├── components/cart/ CartDrawer.client, CartLine, CartSummary, FreeShippingProgress, CartWarnings
├── app/[locale]/(shop)/cart/page.tsx, favorites/page.tsx
└── lib/shopping/ use-cart.ts, use-favorites.ts, shopping-store.ts (counts, favourite id set)
```

## Data model
| Table | Columns |
|---|---|
| Cart | Id, CustomerId unique, CouponCode? (012), UpdatedAt |
| CartItem | Id, CartId, VariantId, Quantity, AddedAt · unique (CartId, VariantId) |
| Favorite | CustomerId, ProductId, CreatedAt · PK (CustomerId, ProductId) |

## Contracts
| Method | Path | Notes |
|---|---|---|
| GET | /cart | `{ lines:[{ variantId, productId, slug, name, imageUrl, color, size, unitPrice, previousUnitPrice?, quantity, maxQty, lineTotal, warnings[] }], itemsCount, subtotal, shippingEstimate:{ from?, isFree }, freeShipping:{ threshold?, remaining? }, coupon?: (012), total }` |
| POST | /cart/items | `{ variantId, quantity }` → cart |
| PATCH | /cart/items/{variantId} | `{ quantity }` → cart |
| DELETE | /cart/items/{variantId} | → cart |
| GET | /favorites | `ProductCardDto[]` |
| GET | /favorites/ids | `number[]` (to fill hearts quickly) |
| PUT / DELETE | /favorites/{productId} | 204 |

Warnings codes: `PRICE_CHANGED`, `QTY_REDUCED`, `UNAVAILABLE`, `OUT_OF_STOCK`. Errors: `CART_LIMIT_LINES`, `CART_LIMIT_QTY`, `VARIANT_NOT_FOUND`, `OUT_OF_STOCK`.

## Design details
- **Guest identity**: first write without `dk_gid` → create `Guid v7`, set cookie (`HttpOnly; Secure; SameSite=Lax; Max-Age=30d; Domain=.darkhadija.com` so API and storefront share it); each write refreshes cookie and Redis TTL.
- **Price memory for warnings**: guest hash stores `qty|priceAtAdd`; SQL CartItem stores `PriceAtAdd`; warning when current ≠ priceAtAdd, then priceAtAdd updated after the cart is viewed (warning shows once).
- **CartPricingService** (Domain): input lines + variants snapshot + settings → output priced lines, warnings, subtotal; used by cart, checkout preview (011) and coupons (012).
- **Merge**: within a transaction load customer cart, add guest lines (sum, cap by stock and limits), union favourites, then `DEL` guest keys; idempotent (merge marker key `guest:{gid}:merged` 5 min).
- **Storefront calls**: browser → API directly on `api.` subdomain with `credentials: 'include'` (cookies same-site); Server Components never read the cart (personal, uncached).
- **Optimistic UI**: favourites toggle optimistic with rollback; cart mutations optimistic for quantity, server response replaces state.
- **Drawer**: opens from inline end, 420 px / full width mobile, focus trap, scrim fade; the only primary button is "إتمام الطلب / Checkout".

## Testing
- Unit: CartPricingService warning cases; merge rules (sum, cap, limits); limits.
- Integration: guest cookie issuance, TTL refresh, Redis and SQL stores via Testcontainers; merge endpoint behaviour.
- E2E: guest add → reload → still there; login merge (with 010).

## Complexity Tracking
None.
