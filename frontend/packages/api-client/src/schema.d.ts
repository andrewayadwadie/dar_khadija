// Generated from openapi.json by "pnpm gen:api". Do not edit.

export interface paths {
    "/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Health of the API, database and cache */
        get: operations["health"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/ping": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** API version and current UTC time */
        get: operations["ping"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/settings/public": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** What every page of the storefront needs, in one language */
        get: operations["getPublicSettings"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/governorates": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The governorates shoppers can choose, in order, with their shipping fee and delivery days */
        get: operations["listPublicGovernorates"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/home-sections": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The shown home sections, in order, with their titles and settings in one language */
        get: operations["listPublicHomeSections"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/pages/{key}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The published about page or a policy, in one language; 404 if it was never published */
        get: operations["getPublicPage"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/cart": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The bag at current prices and stock, newest line first
         * @description Empty without a guest cookie, and then no guest is made. A line that cannot be bought any more has available false and is left out of the subtotal. maxQuantity is the low-stock count of a low variant and 10 otherwise. warnings say what changed since she was last shown the line, with the earlier price or quantity; reading never ends them, POST /cart/seen does. coupon is the code she applied, judged at this moment: APPLIED, or WAITING with the problem and without a discount, until it fits again or she takes it off.
         */
        get: operations["getCart"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/cart/items": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Adds pieces of a variant to the bag, checked against current stock
         * @description 409 OUT_OF_STOCK when the line's new total cannot be filled, with no stock count; 409 CART_LIMIT_QUANTITY over 10 pieces in the line and CART_LIMIT_LINES over 30 lines; 404 PRODUCT_NOT_FOUND for a hidden product or an unknown variant. A refusal leaves the bag as it was. With atLeast the line gets at least that many pieces instead of that many more, for "Buy now"; one that has them stays as it is.
         */
        post: operations["addToCart"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/cart/items/{variantId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Takes a line out of the bag and answers with the bag; one that is not there is fine */
        delete: operations["removeCartLine"];
        options?: never;
        head?: never;
        /**
         * Sets a line's total, checked against current stock, and answers with the bag
         * @description 404 CART_LINE_NOT_FOUND when the bag has no such line and PRODUCT_NOT_FOUND when its product is hidden now; 409 OUT_OF_STOCK, with no stock count, or CART_LIMIT_QUANTITY over 10 pieces. A refusal leaves the line as it was. A change ends the line's own warnings, except that of a price she was not shown.
         */
        patch: operations["updateCartLine"];
        trace?: never;
    };
    "/api/v1/cart/coupon": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Puts a coupon code in the bag when it gives something now, and answers with the bag
         * @description It replaces an older code. Otherwise 409 with the reason, and the bag stays as it was: CART_EMPTY, whatever the code, COUPON_INVALID, COUPON_NOT_STARTED, COUPON_EXPIRED, COUPON_USED_UP, COUPON_NOT_APPLICABLE, COUPON_MIN_SUBTOTAL and COUPON_MIN_ITEMS with the remaining pounds or pieces, COUPON_DELIVERY_FREE, COUPON_NOT_FOR_YOU, COUPON_FIRST_ORDER_ONLY and COUPON_CUSTOMER_LIMIT. 429 RATE_LIMITED after 10 answers COUPON_INVALID in 10 minutes. For a guest the rules about the customer wait until she signs in, and checkedAtCheckout says so.
         */
        post: operations["applyCoupon"];
        /** Takes the coupon code out of the bag and answers with the bag; without one it is fine too */
        delete: operations["removeCoupon"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/cart/seen": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Ends the price and quantity warnings of the lines she was shown
         * @description Send what the bag showed when she closes it. A line whose price or stock has changed again keeps its warnings, and OUT_OF_STOCK and UNAVAILABLE stay. The prices are only compared, never saved or charged. 204 also without a guest cookie, and then no guest is made.
         */
        post: operations["markCartSeen"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/categories": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Visible categories and subcategories in dashboard order */
        get: operations["listPublicCategories"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/categories/{slug}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** A visible category's page, or the current slug when this one is old (404 CATEGORY_NOT_FOUND) */
        get: operations["getPublicCategory"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/products": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * One page of a category, a collection, a text or the whole shop; sold-out products last
         * @description With q, recommended means the best match first and calls count towards the search limit (429 RATE_LIMITED).
         */
        get: operations["listPublicProducts"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/products/by-slug/{slug}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * A visible product's page, or the current slug when this one is old (404 PRODUCT_NOT_FOUND)
         * @description Resolves every slug, including best-sellers and cards, which the literal routes keep as lists.
         */
        get: operations["getPublicProduct"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/products/{id}/variants/availability": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Available options and variants for a visible product */
        get: operations["getVariantAvailability"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/products/best-sellers": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Visible best sellers across all categories in dashboard order */
        get: operations["listBestSellers"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/products/cards": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Cards of the asked products in the asked order; unknown and hidden ones are left out */
        get: operations["listProductCards"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/products/{slug}/similar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Up to 12 visible products sharing the category or a tag, in stock first (404 PRODUCT_NOT_FOUND)
         * @description Ranked by stock, shared tags, same category, best seller, newest, then id. Never the product itself.
         */
        get: operations["listSimilarProducts"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/contact": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Sends a message to the shop, which reads it in the dashboard and by email
         * @description Repeating it with the same sendKey is fine and makes no second message. 400 PHONE_INVALID for a number without its country code that is no Egyptian mobile, 400 CAPTCHA_FAILED when the check ran and refused, so a new token is needed, 429 RATE_LIMITED with Retry-After. Without a token the message is taken, marked as not checked, and has a stricter limit. A refusal saves nothing.
         */
        post: operations["sendContactMessage"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/favorites": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * One page of the shopper's visible favourites, newest first
         * @description Cards show current prices and availability. Empty without a guest cookie.
         */
        get: operations["listFavorites"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/favorites/{productId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Saves a product to the favourites; one already saved keeps its place
         * @description 404 PRODUCT_NOT_FOUND for a hidden product; 409 FAVORITES_LIMIT over 200.
         */
        put: operations["saveFavorite"];
        post?: never;
        /** Removes a product from the favourites; one that is not there is fine */
        delete: operations["removeFavorite"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/home": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Visible home sections in dashboard order, in one language */
        get: operations["getHome"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/newsletter": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Opt into WhatsApp news with an Egyptian mobile number */
        post: operations["joinNewsletter"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/problems": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Takes an error of a page of the storefront or the dashboard, for the error tracker
         * @description Email addresses, long numbers, quoted and Arabic text and everything after a ? are taken out before it is kept, and nothing about the visitor is noted. 20 an hour from one address.
         */
        post: operations["reportProblem"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/reviews": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Approved comments on visible products, the newest first, 12 a page
         * @description rating is the average of every rating that counts, with and without a comment, and ignores the filter. The site shows it from 3 ratings on.
         */
        get: operations["listReviews"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/products/{productId}/my-review": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The shopper's own review of a product, and how she would sign one
         * @description review is null before she sent one, also for a product that does not exist. Reading never makes a guest.
         */
        get: operations["getMyReview"];
        /**
         * Rates a product, or replaces what she sent before
         * @description The stars count at once; a new or changed comment waits for an admin. 400 REVIEW_COMMENT_HAS_LINK for a web or email address, 404 PRODUCT_NOT_FOUND for a hidden product, 429 RATE_LIMITED with Retry-After. A refusal changes nothing.
         */
        put: operations["sendMyReview"];
        post?: never;
        /** Deletes the shopper's own review with its stars; without one it is fine too */
        delete: operations["deleteMyReview"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/search/suggest": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Up to 6 products and 3 categories for a text being typed; without a text or a result, the first main categories */
        get: operations["suggestSearch"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/search/facets": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The filters of a listing with how many products each would leave
         * @description Takes the scope and filters of listPublicProducts. A group's counts use every filter except its own; options with no products are left out unless chosen.
         */
        get: operations["getProductFacets"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/search/log": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Notes a finished search for the dashboard's report, with nothing about who searched
         * @description The server counts the results itself. A text that says nothing, or that may be a phone number or an email address, is not kept; the answer is the same.
         */
        post: operations["logSearch"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/shopper": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The favourites and bag quantities behind the hearts and the header counts, newest first
         * @description Empty without a guest cookie, and then no guest is made. With one, it is kept for another 30 days. Hidden products are left out of the favourites.
         */
        get: operations["getShopper"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/shopper/import": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Copies the lists an older version of the shop kept in the browser
         * @description Favourites oldest first, as the browser kept them. The larger of two quantities wins, so sending it again changes nothing. Lines are capped by stock and the limits; unknown, hidden and sold-out ones are dropped without a message.
         */
        post: operations["importShopperLists"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/addresses": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Her addresses, at most ten: the default first, then the newest */
        get: operations["listAddresses"];
        put?: never;
        /**
         * Saves another address, the default when it is her first, and answers with all of them
         * @description 409 ADDRESS_LIMIT when she has ten and GOVERNORATE_NOT_SERVED when the shop does not deliver there.
         */
        post: operations["createAddress"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/addresses/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Replaces an address and answers with all of them
         * @description 404 ADDRESS_NOT_FOUND, also for another customer's; 409 GOVERNORATE_NOT_SERVED, also when the governorate was switched off since and is not changed.
         */
        put: operations["updateAddress"];
        post?: never;
        /** Deletes an address and answers with the others; after the default, the newest is the default */
        delete: operations["deleteAddress"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/addresses/{id}/default": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Makes it the address that checkout starts with, and answers with all of them */
        post: operations["setDefaultAddress"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/back-in-stock": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The variants of a product she waits for, by the number of her account or the one she confirmed today
         * @description Empty for everybody else, and then no guest is made. With hasProvenPhone, POST /back-in-stock is enough for another variant.
         */
        get: operations["getAlerts"];
        put?: never;
        /**
         * Tells her once, on WhatsApp, when a sold-out variant can be bought again
         * @description For a customer, or a guest who confirmed a number in the last 24 hours; otherwise 403 PHONE_NOT_PROVEN. Asking twice is fine. 404 VARIANT_NOT_FOUND, 409 VARIANT_IN_STOCK, 409 ALERT_LIMIT when the number waits for 20 variants.
         */
        post: operations["askAlert"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/back-in-stock/code": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Sends a guest a code that proves her number for alerts; the answer does not say whether the number has an account
         * @description Counts with the codes for signing in, and is worth nothing for that.
         */
        post: operations["askAlertCode"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/back-in-stock/confirm": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Proves the number with the code and asks for the variant
         * @description The number stays confirmed for this browser for 24 hours, also when the variant is refused as by POST /back-in-stock.
         */
        post: operations["confirmAlert"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/back-in-stock/{variantId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Takes an alert back; one that is not there is fine */
        delete: operations["cancelAlert"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/checkout": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * What her bag costs, delivered, and whether she can order it
         * @description Lines are as in GET /cart; those that cannot be bought are in leftOut and stay in the bag. blockedBy says that she has too many open orders or that the total is above maxTotal. It changes nothing. 409 GOVERNORATE_NOT_SERVED when the shop does not deliver there.
         */
        get: operations["getCheckout"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/checkout/place-order": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Orders what can be bought of her bag, paid on delivery
         * @description Send what GET /checkout showed as seen; it is only compared. 201 with a new order, 200 with the same one when the idempotencyKey was used before. 409 OUT_OF_STOCK, BAG_CHANGED or PRICE_CHANGED when something is not as she saw it: read GET /checkout again and let her confirm, with the same key. Also 409 CART_EMPTY, TOO_MANY_OPEN_ORDERS, COD_LIMIT_EXCEEDED, GOVERNORATE_NOT_SERVED and CONCURRENCY_CONFLICT (try once more with the same key), 404 ADDRESS_NOT_FOUND, 403 CUSTOMER_BLOCKED and 429 RATE_LIMITED. A refusal changes nothing.
         */
        post: operations["placeOrder"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/otp/send": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Sends a sign-in code on WhatsApp; the answer does not say whether the phone has an account */
        post: operations["sendCustomerCode"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/otp/verify": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Signs her in with the code, or answers a token with which a phone without an account can register */
        post: operations["verifyCustomerCode"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/register": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Makes an account for the phone she has just proven, and signs her in */
        post: operations["registerCustomer"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/refresh": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Renews her session from its cookie; a refusal clears the cookies, and she is a guest */
        post: operations["refreshCustomer"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/logout": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Ends her session on this device; fine also without one */
        post: operations["logoutCustomer"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/orders": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Her orders, the newest first, ten a page */
        get: operations["listMyOrders"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/orders/{number}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * One of her orders as she ordered it, with its statuses so far
         * @description 404 ORDER_NOT_FOUND, also for another customer's order.
         */
        get: operations["getMyOrder"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/orders/{number}/cancel": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Cancels one of her orders while it is pending, and answers with the order
         * @description The reason is ChangedMind, WrongItems, WrongAddress, TakesTooLong or CustomerOther. 409 ORDER_NOT_CANCELLABLE once the shop has confirmed it, or when it was cancelled before; 404 ORDER_NOT_FOUND, also for another customer's order.
         */
        post: operations["cancelMyOrder"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** What she registered with and changed since */
        get: operations["getProfile"];
        /** Changes her details; a new phone needs a code first */
        put: operations["updateProfile"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/phone/code": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Sends a code to the phone she wants to change to */
        post: operations["sendPhoneCode"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/phone": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Changes her phone with the code, ends her other sessions and tells the old number */
        post: operations["confirmPhone"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/deletion/code": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Sends a code to her own phone, to delete the account with */
        post: operations["sendDeletionCode"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/deletion": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Erases her account at once and for good, and clears the cookies */
        post: operations["deleteAccount"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/reviews": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Her own reviews, the newest first, ten a page
         * @description status is PENDING, PUBLISHED, NOT_PUBLISHED or COUNTED (stars without a comment). The product has a slug only while shoppers see it.
         */
        get: operations["listMyReviews"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/seo/sitemap": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Visible categories, published pages and the number of product sitemap parts */
        get: operations["getSitemap"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/seo/sitemap/products": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Visible products in ID order, 10,000 per page starting at page 1 */
        get: operations["getSitemapProducts"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/auth/login": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Starts signing in; the answer holds a session or the next step */
        post: operations["adminLogin"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/auth/2fa": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Continues signing in with a code or a recovery code */
        post: operations["adminVerifyTwoFactor"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/auth/password/first": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Continues signing in by replacing a temporary password */
        post: operations["adminChangeFirstPassword"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/auth/refresh": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** New access token from the refresh cookie */
        post: operations["adminRefresh"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/auth/logout": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Ends this session */
        post: operations["adminLogout"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/auth/logout-all": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Ends every session of the signed-in admin */
        post: operations["adminLogoutAll"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/auth/sessions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Where the signed-in admin is signed in, this session first */
        get: operations["adminSessions"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/auth/sessions/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Ends one of her own sessions, also when it is over already (404 SESSION_NOT_FOUND) */
        delete: operations["adminEndSession"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/auth/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The signed-in admin and what she may do */
        get: operations["adminMe"];
        /** Changes her own name, language and theme */
        put: operations["adminUpdateMe"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/auth/password": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Changes her own password and ends her other sessions */
        put: operations["adminChangePassword"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/auth/2fa/setup": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** New key for an authenticator app */
        post: operations["adminBeginTwoFactorSetup"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/auth/2fa/confirm": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Turns two-factor sign-in on with the first code */
        post: operations["adminConfirmTwoFactorSetup"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/auth/2fa/disable": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Turns off her own two-factor sign-in, with a code as proof */
        post: operations["adminDisableTwoFactor"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/auth/2fa/recovery-codes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Ten new recovery codes; the old ones stop working */
        post: operations["adminRegenerateRecoveryCodes"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/users": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Admins, active ones first */
        get: operations["listAdmins"];
        put?: never;
        /** New admin with a temporary password */
        post: operations["createAdmin"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/users/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** One admin */
        get: operations["getAdmin"];
        /** Changes name and role */
        put: operations["updateAdmin"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/users/{id}/active": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Activates or deactivates; deactivating ends her sessions */
        patch: operations["setAdminActive"];
        trace?: never;
    };
    "/api/v1/admin/users/{id}/reset-password": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Sets a temporary password and ends her sessions */
        post: operations["resetAdminPassword"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/users/{id}/2fa": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Turns off another admin's two-factor sign-in and ends her sessions */
        delete: operations["resetAdminTwoFactor"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/audit-log": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Who did what and when, newest first; from and to are whole days in Cairo */
        get: operations["listAuditLog"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/categories": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Every category in order, children under their parent, inactive ones included */
        get: operations["listCategoryTree"];
        put?: never;
        /** Adds a category at the end of its parent's list; the slug is made from the English name when empty */
        post: operations["createCategory"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/categories/order": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Arranges the whole tree, two levels at most, or changes nothing */
        put: operations["reorderCategories"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/categories/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** One category with all its fields */
        get: operations["getCategory"];
        /** Replaces a category's fields; turning it off hides it, its children and their products from shoppers */
        put: operations["updateCategory"];
        post?: never;
        /** Marks a category deleted; refused while it has child categories or products */
        delete: operations["deleteCategory"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/pages": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The five pages, published or not */
        get: operations["listPages"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/pages/{key}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The draft of one page, in both languages */
        get: operations["getPage"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/pages/{key}/draft": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Replaces the draft, which may be incomplete; shoppers see no difference */
        put: operations["savePageDraft"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/pages/{key}/publish": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Shows the saved draft to shoppers; it needs title and text in both languages */
        post: operations["publishPage"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/coupons": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Coupons with what they did, by name, code, status and type; archived ones only when asked for */
        get: operations["listCoupons"];
        put?: never;
        /** Adds a coupon with one code, or a batch with codePrefix and codesCount (400 with the fields, 409 COUPON_CODE_TAKEN) */
        post: operations["createCoupon"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/coupons/new-code": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** A readable code that no coupon has yet; it is not reserved */
        get: operations["newCouponCode"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/coupons/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** One coupon with its status now, and the names of what it was limited to */
        get: operations["getCoupon"];
        /** Replaces a coupon for future orders (409 COUPON_LOCKED for another code or type of a used one, COUPON_LIMIT_BELOW_USES, COUPON_CODE_TAKEN, COUPON_ARCHIVED, CONCURRENCY_CONFLICT) */
        put: operations["updateCoupon"];
        post?: never;
        /** Deletes a coupon that no order has, and archives any other for good (409 COUPON_ARCHIVED) */
        delete: operations["deleteCoupon"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/coupons/{id}/active": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Stops a coupon at once or lets it work again (409 COUPON_ARCHIVED, CONCURRENCY_CONFLICT) */
        patch: operations["setCouponActive"];
        trace?: never;
    };
    "/api/v1/admin/coupons/{id}/report": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** What a coupon did, and its uses per day: of the last 30 days, or from and to, at most 92 days */
        get: operations["getCouponReport"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/coupons/{id}/uses": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The orders that have a coupon, newest first, also cancelled ones */
        get: operations["listCouponUses"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/coupons/{id}/uses/export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * The same orders, up to 10,000, as UTF-8 CSV without phones (409 EXPORT_TOO_LARGE)
         * @description A POST, because it leaves an audit entry.
         */
        post: operations["exportCouponUses"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/coupons/{id}/codes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The codes of a batch, each with the order that used it (404 for a coupon with one code) */
        get: operations["listCouponCodes"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/coupons/{id}/codes/export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * All codes of a batch as UTF-8 CSV (404 for a coupon with one code)
         * @description A POST, because it leaves an audit entry.
         */
        post: operations["exportCouponCodes"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/customers/search": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * At most 10 customers by words of their name or by their whole phone
         * @description A read. It is a POST so that names and phones are never part of an address.
         */
        post: operations["findCustomers"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/customers/list": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Customers with their orders, by phone, email, name, gender, age, orders, block and day of registration
         * @description A read. It is a POST so that names, phones and emails are never part of an address.
         */
        post: operations["listCustomers"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/customers/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** What everyone who works on orders may see: name, phone, addresses, open orders and whether she is blocked */
        get: operations["getCustomer"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/customers/{id}/details": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Her profile, what her orders came to, and why she is blocked */
        get: operations["getCustomerDetails"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/customers/{id}/coupons": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The orders in which she used a coupon, newest first */
        get: operations["listCustomerCoupons"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/customers/{id}/block": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Ends all her sessions at once and keeps her from signing in and ordering (409 CUSTOMER_BLOCK_CHANGED) */
        post: operations["blockCustomer"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/customers/{id}/unblock": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Lets her sign in again; her old sessions stay ended (409 CUSTOMER_BLOCK_CHANGED) */
        post: operations["unblockCustomer"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/customers/export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Exports up to 10,000 matching customers to UTF-8 CSV, for the Owner */
        post: operations["exportCustomers"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/home-sections": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** All eight home sections, in order, in both languages, and who saved them last */
        get: operations["getHomeSections"];
        /** Replaces every home section, in order, with its row version, or nothing */
        put: operations["updateHomeSections"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/lookups/{kind}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Every item of one kind (product-types, age-groups, colors, sizes, tags, materials, occasions, seasons or fits), in order, with the inactive ones */
        get: operations["listLookups"];
        put?: never;
        /** Adds an item at the end of its list; the slug is made from the English name when empty */
        post: operations["createLookup"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/lookups/{kind}/order": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Puts every item of the kind (for sizes, of one group) in this order, or none */
        put: operations["reorderLookups"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/lookups/{kind}/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Replaces an item's fields; an inactive item stays on its products but is no longer offered */
        put: operations["updateLookup"];
        post?: never;
        /** Deletes an item no product uses; one in use gives 409 LOOKUP_IN_USE with productCount */
        delete: operations["deleteLookup"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/messages/search": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Messages newest first, by status, topic, phone, order number or name; all but spam unless it is asked for
         * @description A read, but a POST so that names and phones are never part of an address.
         */
        post: operations["searchMessages"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/messages/counts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** How many messages each status has, and whether their emails are not getting through */
        get: operations["countMessages"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/messages/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** One message with its order, note and email; it does not count as reading it */
        get: operations["getMessage"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/messages/{id}/read": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Notes that somebody opened the message; a second time changes nothing */
        post: operations["markMessageRead"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/messages/{id}/take": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Takes a new message; any other one stays as it is (409 CONCURRENCY_CONFLICT)
         * @description Sent together with opening WhatsApp. The answer names who has the message now. Of two who take it at the same moment the second gets a 409.
         */
        post: operations["takeMessage"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/messages/{id}/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Changes the status of a message; spam can only become new again (409 MESSAGE_IS_SPAM, CONCURRENCY_CONFLICT) */
        put: operations["setMessageStatus"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/messages/{id}/note": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Saves a note of the staff on a message; empty takes it away (409 CONCURRENCY_CONFLICT) */
        put: operations["saveMessageNote"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/orders/{id}/print": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Order data for the invoice and packing slip, with the number as a PNG QR code */
        get: operations["getOrderPrint"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/orders/export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Exports up to 10,000 matching orders to UTF-8 CSV */
        post: operations["exportOrders"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/orders/governorates": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Governorate names for filtering current and historical orders */
        get: operations["listOrderGovernorates"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/categories/{id}/products/order": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Every product of the category in its order, drafts and archived ones included */
        get: operations["getCategoryProductOrder"];
        /** Puts every product of the category in this order, or none (409 ORDER_OUT_OF_DATE) */
        put: operations["reorderCategoryProducts"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/best-sellers/order": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Every best seller, from any category, in their own order */
        get: operations["getBestSellerOrder"];
        /** Puts every best seller in this order, or none (409 ORDER_OUT_OF_DATE) */
        put: operations["reorderBestSellers"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/products/{id}/best-seller": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Flags the product as a best seller, last in their list, or takes it out */
        patch: operations["setBestSeller"];
        trace?: never;
    };
    "/api/v1/admin/orders/search": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Orders newest first, by status, lateness, day in Cairo, governorate, number, phone or name
         * @description A read. It is a POST so that names and phones are never part of an address.
         */
        post: operations["searchOrders"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/orders/counts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** How many orders each status has, how many are late, and the id of the newest one */
        get: operations["countOrders"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/orders/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Everything about an order, with its history and what can be done next */
        get: operations["getOrder"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/orders/{id}/delivery-quote": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The fee and total if the order went to this governorate (409 GOVERNORATE_NOT_SERVED, ORDER_DELIVERY_LOCKED) */
        get: operations["quoteDelivery"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/orders/{id}/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Takes the next step or cancels, which puts the stock back (409 ORDER_STATUS_INVALID, CONCURRENCY_CONFLICT) */
        patch: operations["changeOrderStatus"];
        trace?: never;
    };
    "/api/v1/admin/orders/{id}/returns": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Takes whole lines back from a sent order (409 ORDER_LINE_NOT_RETURNABLE, ORDER_STATUS_INVALID, CONCURRENCY_CONFLICT) */
        post: operations["returnOrderLines"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/orders/{id}/delivery": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Replaces recipient and address until the order is shipped (409 PRICE_CHANGED when the total is not seenTotal, ORDER_DELIVERY_LOCKED, GOVERNORATE_NOT_SERVED, CONCURRENCY_CONFLICT) */
        put: operations["correctDelivery"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/orders/{id}/note": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Replaces the staff's note, which the customer never sees (409 CONCURRENCY_CONFLICT) */
        put: operations["updateOrderNote"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/orders/{id}/notifications/{type}/resend": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Sends a WhatsApp message about the order again after it failed (404 NOTIFICATION_NOT_FOUND, 409 NOTIFICATION_NOT_FAILED, NOTIFICATION_OUTDATED) */
        post: operations["resendOrderNotification"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/overview/orders": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** How many orders were placed in a period and in the one before */
        get: operations["getOverviewOrders"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/overview/sales": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Delivered and expected revenue, delivered orders, their average and new customers of a period, with the chart */
        get: operations["getOverviewSales"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/overview/top": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The 5 products and the 5 coupons with the most delivered revenue in a period */
        get: operations["getOverviewTop"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/products": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The product list: search in Arabic however it is written or by SKU, filters, sorting and pages */
        get: operations["listProducts"];
        put?: never;
        /** Adds a draft at the end of its category; the slug is made from the English name when empty */
        post: operations["createProduct"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/products/search": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** The product list for the dashboard search, with names and phones kept out of the address */
        post: operations["searchAdminProducts"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/products/{id}/duplicate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** A draft copy last in the same category, with a new slug, copied pictures and new variants without stock */
        post: operations["duplicateProduct"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/products/bulk": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Activates, deactivates, moves or sets best seller on each product on its own; lists the ones skipped and why */
        post: operations["bulkUpdateProducts"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/products/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** One product with its variants and pictures; the cost price only for admins who may change the catalogue */
        get: operations["getProduct"];
        /** Replaces a product's fields; 409 CONCURRENCY_CONFLICT when someone changed it since rowVersion */
        put: operations["updateProduct"];
        post?: never;
        /** Marks a product deleted */
        delete: operations["deleteProduct"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/products/{id}/publish": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Shows a product to shoppers; PRODUCT_NOT_PUBLISHABLE lists what is missing */
        post: operations["publishProduct"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/products/{id}/archive": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Hides a product from shoppers */
        post: operations["archiveProduct"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/products/{id}/variants": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Replaces the colour and size matrix with its stock; 409 CONCURRENCY_CONFLICT when the product changed */
        put: operations["saveProductVariants"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/products/{id}/images": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Adds up to 10 JPEG, PNG or WebP pictures of at most 10 MB each, stored as WebP; IMAGE_INVALID otherwise */
        post: operations["uploadProductImages"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/products/{id}/images/order": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Puts every picture in this order, the cover first; 409 ORDER_OUT_OF_DATE or CONCURRENCY_CONFLICT */
        put: operations["reorderProductImages"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/products/{id}/images/{imageId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Takes a picture off; its files are deleted in the background */
        delete: operations["deleteProductImage"];
        options?: never;
        head?: never;
        /** Saves a picture's alt text and the colour it shows */
        patch: operations["describeProductImage"];
        trace?: never;
    };
    "/api/v1/admin/reports/sales": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Orders placed, orders delivered, revenue, discounts, delivery fees and cash by day, week or month */
        get: operations["getSalesReport"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/reports/categories": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Pieces and delivered revenue by the category each product is in now, under the main categories */
        get: operations["getCategoryReport"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/reports/products": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Pieces and delivered revenue by product, 50 on a page, with the totals of all */
        get: operations["getProductReport"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/reports/governorates": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Delivered orders, their revenue and delivery fees by governorate */
        get: operations["getGovernorateReport"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/reports/coupons": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Delivered orders, discounts, waived delivery and revenue by coupon, and of the orders without one */
        get: operations["getCouponSalesReport"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/reports/cancellations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** What became of the orders placed in a period: open, delivered, cancelled and why, and returned */
        get: operations["getCancellationReport"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/reports/export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Exports a report to UTF-8 CSV, up to 10,000 rows and without its total */
        post: operations["exportReport"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/reviews": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Reviews newest first, by status, stars and product; stars without a comment only when asked for */
        get: operations["listReviewsForAdmins"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/reviews/counts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** How many reviews each status has, with the same withComment as the list */
        get: operations["countReviews"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/reviews/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** One review as it is now, for a decision that was refused because it changed */
        get: operations["getReviewForAdmins"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/reviews/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Approves, declines or sends back 1 to 100 reviews
         * @description Each review is decided on its own. One that no longer fits is left as it is and named in skipped: REVIEW_CHANGED when its version is an old one, REVIEW_NOT_FOUND when she deleted it, REVIEW_HAS_NO_COMMENT when stars alone are to wait for a decision.
         */
        post: operations["setReviewStatus"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/reviews/{id}/featured": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Puts an approved comment first on the home page or takes it back (409 REVIEW_NOT_APPROVED, CONCURRENCY_CONFLICT) */
        put: operations["featureReview"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/reviews/{id}/note": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Saves a note of the staff on a review; empty takes it away (409 CONCURRENCY_CONFLICT) */
        put: operations["saveReviewNote"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/insights/search": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The 20 texts searched most and the 20 that matched nothing, with how often */
        get: operations["getSearchInsights"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/popular-searches": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The searches offered to shoppers before they type, in order */
        get: operations["listPopularSearches"];
        /** Replaces the whole list: at most 5 texts of up to 60 characters, each in both languages */
        put: operations["savePopularSearches"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/search-synonyms": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Every group of words that mean the same, the newest first */
        get: operations["listSynonymGroups"];
        put?: never;
        /** Joins 2 to 10 single words; one that another group has gives 409 SYNONYM_WORD_TAKEN with that word */
        post: operations["createSynonymGroup"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/search-synonyms/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Replaces the words of a group */
        put: operations["updateSynonymGroup"];
        post?: never;
        /** Its words no longer find each other */
        delete: operations["deleteSynonymGroup"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/security-settings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Whether every admin needs two-factor sign-in */
        get: operations["getSecuritySettings"];
        /** Requires two-factor sign-in for every admin, or stops requiring it */
        put: operations["updateSecuritySettings"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/settings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Every store setting, in both languages */
        get: operations["getSettings"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/settings/contact": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Replaces the whole contact tab with its phone numbers and social links, or nothing */
        put: operations["updateContactSettings"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/settings/shipping": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Replaces both thresholds and every governorate, in order, or nothing */
        put: operations["updateShippingSettings"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/settings/announcement": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Replaces the announcement bar: texts, link, on or off, and its dates */
        put: operations["updateAnnouncementSettings"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/settings/seo": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Replaces the title, description and picture that pages without their own use */
        put: operations["updateSeoSettings"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/phones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Every phone number, in order */
        get: operations["listPhones"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/social-links": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Every social link, in order, with the inactive ones */
        get: operations["listSocialLinks"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/governorates": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** All 27 governorates, in order, with the inactive ones */
        get: operations["listGovernorates"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/size-guides": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Every size guide */
        get: operations["listSizeGuides"];
        put?: never;
        /** Adds the guide of a category or a product type (409 SIZE_GUIDE_TAKEN when it has one) */
        post: operations["createSizeGuide"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/size-guides/find": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The guide a product shows: its category's, else the parent category's, else its type's */
        get: operations["findSizeGuide"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/size-guides/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["getSizeGuide"];
        put: operations["updateSizeGuide"];
        post?: never;
        delete: operations["deleteSizeGuide"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/variants/{id}/stock-adjust": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Adds to or takes from a variant's stock with a reason (400 STOCK_NEGATIVE) */
        post: operations["adjustStock"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/variants/{id}/stock-history": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Every stock movement of the variant, newest first */
        get: operations["getStockHistory"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/stock/low": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Variants still offered with less stock than the shop's threshold, out of stock first */
        get: operations["listLowStock"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/admin/uploads/images": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Stores a JPEG, PNG or WebP picture of at most 8 MB and 40 megapixels as WebP */
        post: operations["uploadImage"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        AccessTokenResponse: {
            accessToken: string;
            /** Format: int32 */
            expiresIn: number;
        };
        AddedToCart: {
            /** Format: int32 */
            variantId: number;
            /** Format: int32 */
            quantity: number;
            /** Format: int32 */
            itemsCount: number;
        };
        AddressInput: {
            /** Format: int32 */
            governorateId: number;
            city: string;
            street: string;
            building: string;
            label?: null | string;
            area?: null | string;
            floor?: null | string;
            apartment?: null | string;
            landmark?: null | string;
            extraPhone?: null | string;
        };
        AddressView: {
            /** Format: int32 */
            id: number;
            label: null | string;
            /** Format: int32 */
            governorateId: number;
            governorate: string;
            city: string;
            area: null | string;
            street: string;
            building: string;
            floor: null | string;
            apartment: null | string;
            landmark: null | string;
            extraPhone: null | string;
            isDefault: boolean;
            deliverable: boolean;
        };
        AddToCart: {
            /** Format: int32 */
            variantId: number;
            /** Format: int32 */
            quantity: number;
            /** @default false */
            atLeast: boolean;
        };
        AdminCustomerAddress: {
            /** Format: int32 */
            id: number;
            label: null | string;
            governorateNameAr: string;
            governorateNameEn: string;
            city: string;
            area: null | string;
            street: string;
            building: string;
            floor: null | string;
            apartment: null | string;
            landmark: null | string;
            extraPhone: null | string;
            isDefault: boolean;
        };
        AdminCustomerBlock: {
            reason: string;
            by: string;
            /** Format: date-time */
            at: string;
        };
        AdminCustomerDetails: {
            email: null | string;
            gender: components["schemas"]["Gender"];
            /** Format: date */
            dateOfBirth: string;
            locale: components["schemas"]["Language"];
            /** Format: date-time */
            registeredAt: string;
            /** Format: date-time */
            lastSignInAt: string;
            /** Format: int32 */
            orders: number;
            /** Format: int32 */
            delivered: number;
            /** Format: int32 */
            cancelled: number;
            /** Format: int32 */
            returned: number;
            /** Format: double */
            totalSpent: number;
            block: null | components["schemas"]["AdminCustomerBlock"];
        };
        AdminCustomerRow: {
            /** Format: int32 */
            id: number;
            name: string;
            phone: string;
            /** Format: int32 */
            orders: number;
            /** Format: double */
            totalSpent: number;
            /** Format: date-time */
            lastOrderAt: null | string;
            /** Format: date-time */
            registeredAt: string;
            isBlocked: boolean;
        };
        AdminCustomerView: {
            /** Format: int32 */
            id: number;
            name: string;
            phone: string;
            isBlocked: boolean;
            /** Format: int32 */
            openOrders: number;
            addresses: components["schemas"]["AdminCustomerAddress"][];
        };
        AdminDetails: {
            /** Format: int32 */
            id: number;
            email: string;
            fullName: string;
            role: components["schemas"]["AdminRole"];
            isActive: boolean;
            mustChangePassword: boolean;
            twoFactorEnabled: boolean;
            /** Format: date-time */
            lastLoginAt: null | string;
            /** Format: date-time */
            createdAt: string;
        };
        AdminMessageEmail: {
            state: components["schemas"]["ContactEmailState"];
            /** Format: date-time */
            sentAt: null | string;
        };
        AdminMessageOrder: {
            /** Format: int32 */
            id: number;
            number: string;
            isOfAnotherPhone: boolean;
        };
        AdminMessageRow: {
            /** Format: int32 */
            id: number;
            name: string;
            phone: string;
            type: components["schemas"]["ContactMessageType"];
            orderNumber: null | string;
            excerpt: string;
            status: components["schemas"]["ContactMessageStatus"];
            isRead: boolean;
            isChecked: boolean;
            email: components["schemas"]["ContactEmailState"];
            handledBy: null | string;
            /** Format: date-time */
            sentAt: string;
        };
        AdminMessageView: {
            /** Format: int32 */
            id: number;
            version: string;
            name: string;
            phone: string;
            type: components["schemas"]["ContactMessageType"];
            orderNumber: null | string;
            order: null | components["schemas"]["AdminMessageOrder"];
            message: string;
            locale: components["schemas"]["Language"];
            isChecked: boolean;
            hasAccount: boolean;
            status: components["schemas"]["ContactMessageStatus"];
            isRead: boolean;
            handledBy: null | string;
            /** Format: date-time */
            handledAt: null | string;
            internalNote: null | string;
            email: components["schemas"]["AdminMessageEmail"];
            /** Format: date-time */
            sentAt: string;
        };
        AdminOrderCoupon: {
            /** Format: int32 */
            id: number;
            code: string;
            type: components["schemas"]["CouponType"];
            /** Format: double */
            value: null | number;
        };
        AdminOrderCustomer: {
            /** Format: int32 */
            id: number;
            name: null | string;
            phone: null | string;
            isBlocked: boolean;
        };
        AdminOrderDelivery: {
            recipientName: null | string;
            recipientPhone: null | string;
            hasOtherRecipient: boolean;
            /** Format: int32 */
            governorateId: number;
            governorateNameAr: string;
            governorateNameEn: string;
            city: null | string;
            area: null | string;
            street: null | string;
            building: null | string;
            floor: null | string;
            apartment: null | string;
            landmark: null | string;
            extraPhone: null | string;
        };
        AdminOrderEvent: {
            /** Format: int32 */
            id: number;
            kind: components["schemas"]["OrderEventKind"];
            fromStatus: null | components["schemas"]["OrderStatus"];
            toStatus: components["schemas"]["OrderStatus"];
            /** Format: date-time */
            createdAt: string;
            actorType: components["schemas"]["OrderActorType"];
            adminName: null | string;
            note: null | string;
            changedFields: string[];
        };
        AdminOrderItem: {
            /** Format: int32 */
            id: number;
            /** Format: int32 */
            productId: number;
            sku: string;
            productNameAr: string;
            productNameEn: string;
            colorNameAr: null | string;
            colorNameEn: null | string;
            sizeCode: null | string;
            imageUrl: null | string;
            /** Format: double */
            unitPrice: number;
            /** Format: int32 */
            quantity: number;
            /** Format: double */
            lineTotal: number;
            /** Format: date-time */
            returnedAt: null | string;
            restocked: boolean;
            /** Format: double */
            discount: number;
        };
        AdminOrderNotification: {
            type: components["schemas"]["OrderNotificationType"];
            state: components["schemas"]["NotificationState"];
            /** Format: date-time */
            at: string;
            failure: null | components["schemas"]["NotificationFailure"];
            canResend: boolean;
        };
        AdminOrderRow: {
            /** Format: int32 */
            id: number;
            number: string;
            status: components["schemas"]["OrderStatus"];
            isLate: boolean;
            /** Format: date-time */
            placedAt: string;
            customerName: null | string;
            recipientName: null | string;
            recipientPhone: null | string;
            governorateNameAr: string;
            governorateNameEn: string;
            /** Format: double */
            total: number;
            customer: null | components["schemas"]["OrderingCustomer"];
        };
        AdminOrderView: {
            /** Format: int32 */
            id: number;
            number: string;
            status: components["schemas"]["OrderStatus"];
            isLate: boolean;
            /** Format: date-time */
            placedAt: string;
            version: string;
            allowedStatuses: components["schemas"]["OrderStatus"][];
            canCorrectDelivery: boolean;
            customer: null | components["schemas"]["AdminOrderCustomer"];
            delivery: components["schemas"]["AdminOrderDelivery"];
            items: components["schemas"]["AdminOrderItem"][];
            /** Format: double */
            subtotal: number;
            /** Format: double */
            shippingFee: number;
            /** Format: double */
            total: number;
            /** Format: double */
            amountToCollect: number;
            cancelReason: null | components["schemas"]["CancelReason"];
            customerNote: null | string;
            adminNote: null | string;
            /** Format: date-time */
            erasedAt: null | string;
            history: components["schemas"]["AdminOrderEvent"][];
            /** Format: double */
            discount: number;
            /** Format: double */
            shippingDiscount: number;
            coupon: null | components["schemas"]["AdminOrderCoupon"];
            notifications: components["schemas"]["AdminOrderNotification"][];
        };
        AdminProfile: {
            /** Format: int32 */
            id: number;
            fullName: string;
            email: string;
            role: components["schemas"]["AdminRole"];
            permissions: string[];
            twoFactorEnabled: boolean;
            /** Format: date-time */
            twoFactorEnabledAt: null | string;
            /** Format: int32 */
            recoveryCodesLeft: null | number;
            /** Format: date-time */
            passwordChangedAt: null | string;
            preferredLocale: null | string;
            preferredTheme: null | string;
        };
        AdminReviewView: {
            /** Format: int32 */
            id: number;
            version: string;
            product: components["schemas"]["ReviewedProduct"];
            /** Format: int32 */
            rating: number;
            comment: null | string;
            nameAr: null | string;
            nameEn: null | string;
            isGuest: boolean;
            isVerified: boolean;
            status: components["schemas"]["ReviewStatus"];
            isFeatured: boolean;
            internalNote: null | string;
            /** Format: date-time */
            sentAt: string;
            moderatedBy: null | string;
            /** Format: date-time */
            moderatedAt: null | string;
        };
        /** @enum {unknown} */
        AdminRole: "Owner" | "Manager" | "OrdersStaff";
        AdminSessionView: {
            /** Format: uuid */
            id: string;
            browser: null | string;
            system: null | string;
            ip: null | string;
            /** Format: date-time */
            signedInAt: string;
            /** Format: date-time */
            lastActiveAt: string;
            isCurrent: boolean;
        };
        AdminSettings: {
            contact: components["schemas"]["ContactSettings"];
            phones: components["schemas"]["PhoneView"][];
            socialLinks: components["schemas"]["SocialLinkView"][];
            shipping: components["schemas"]["ShippingSettings"];
            announcement: components["schemas"]["AnnouncementSettings"];
            seo: components["schemas"]["SeoSettings"];
        };
        AlertsView: {
            variantIds: number[];
            hasProvenPhone: boolean;
        };
        AmountFigure: {
            /** Format: double */
            value: number;
            /** Format: double */
            previous: number;
        };
        AnnouncementSettings: {
            textAr: null | string;
            textEn: null | string;
            link: null | string;
            isActive: boolean;
            /** Format: date-time */
            startsAt: null | string;
            /** Format: date-time */
            endsAt: null | string;
            /** Format: int32 */
            version: number;
            /** Format: date-time */
            savedAt: null | string;
            savedBy: null | string;
        };
        ApplyCouponBody: {
            code: null | string;
        };
        AskAlert: {
            /** Format: int32 */
            variantId: number;
            locale: components["schemas"]["Language"];
        };
        AskCode: {
            phone: string;
            locale: components["schemas"]["Language"];
        };
        /** @enum {unknown} */
        AuditCategory: "Change" | "Security" | "SignIn";
        AuditChange: {
            old: null | components["schemas"]["JsonElement"];
            new: null | components["schemas"]["JsonElement"];
        };
        AuditEntry: {
            /** Format: int64 */
            id: number;
            /** Format: date-time */
            createdAt: string;
            category: components["schemas"]["AuditCategory"];
            action: string;
            /** Format: int32 */
            adminId: null | number;
            adminName: null | string;
            entityType: string;
            entityId: null | string;
            changes: null | {
                [key: string]: components["schemas"]["AuditChange"];
            };
            ip: null | string;
        };
        AuthReply: {
            status: components["schemas"]["AuthStatus"];
            registrationToken: null | string;
            listsFull: null | boolean;
        };
        /** @enum {unknown} */
        AuthStatus: "signedIn" | "registrationRequired";
        AvailableColor: {
            /** Format: int32 */
            id: number;
            name: string;
            hex: string;
            available: boolean;
        };
        AvailableSize: {
            /** Format: int32 */
            id: number;
            code: string;
            available: boolean;
        };
        AverageFigure: {
            /** Format: double */
            value: null | number;
            /** Format: double */
            previous: null | number;
        };
        BeginTwoFactorSetup: {
            challengeToken?: null | string;
        };
        BestSellerBody: {
            isBestSeller: boolean;
        };
        BlockCustomerBody: {
            reason: null | string;
        };
        /** @enum {unknown} */
        BulkProductAction: "Activate" | "Deactivate" | "Move" | "BestSeller";
        BulkProductsBody: {
            ids: number[];
            action: components["schemas"]["BulkProductAction"];
            /** Format: int32 */
            categoryId?: null | number;
            isBestSeller?: null | boolean;
        };
        BulkProductsResult: {
            updated: number[];
            skipped: components["schemas"]["BulkSkip"][];
        };
        BulkSkip: {
            /** Format: int32 */
            id: number;
            code: string;
            missing: string[];
        };
        CancellationReport: {
            range: components["schemas"]["DateRange"];
            /** Format: int32 */
            placed: number;
            /** Format: int32 */
            open: number;
            /** Format: int32 */
            delivered: number;
            /** Format: int32 */
            cancelled: number;
            /** Format: double */
            cancelledRate: null | number;
            byReason: components["schemas"]["CancelledFor"][];
            /** Format: int32 */
            returned: number;
            /** Format: double */
            returnedRate: null | number;
            /** Format: double */
            returnedLinesValue: number;
        };
        /** @enum {unknown} */
        CancelledBy: "Customer" | "Staff";
        CancelledFor: {
            reason: components["schemas"]["CancelReason"];
            by: components["schemas"]["CancelledBy"];
            /** Format: int32 */
            count: number;
        };
        CancelMyOrderBody: {
            reason: components["schemas"]["CancelReason"];
        };
        /** @enum {unknown} */
        CancelReason: "ChangedMind" | "WrongItems" | "WrongAddress" | "TakesTooLong" | "CustomerOther" | "NoAnswer" | "CustomerAsked" | "OutOfStock" | "Suspicious" | "StaffOther";
        CardColor: {
            name: string;
            hex: string;
        };
        CardImage: {
            url: string;
            /** Format: int32 */
            width: number;
            /** Format: int32 */
            height: number;
            lqip: string;
            alt: null | string;
        };
        /** @enum {unknown} */
        CartCouponStatus: "APPLIED" | "WAITING";
        CartCouponView: {
            code: string;
            title: null | string;
            description: null | string;
            type: null | components["schemas"]["CouponType"];
            /** Format: double */
            value: null | number;
            status: components["schemas"]["CartCouponStatus"];
            problem: null | components["schemas"]["CouponProblem"];
            /** Format: double */
            remaining: null | number;
            checkedAtCheckout: boolean;
        };
        CartLineView: {
            /** Format: int32 */
            variantId: number;
            /** Format: int32 */
            productId: number;
            slug: string;
            name: string;
            image: null | components["schemas"]["CardImage"];
            color: null | string;
            size: null | string;
            /** Format: double */
            unitPrice: number;
            /** Format: double */
            previousUnitPrice: null | number;
            /** Format: int32 */
            quantity: number;
            /** Format: int32 */
            previousQuantity: null | number;
            /** Format: int32 */
            maxQuantity: number;
            /** Format: double */
            lineTotal: number;
            available: boolean;
            warnings: components["schemas"]["CartWarning"][];
        };
        CartShippingView: {
            /** Format: double */
            from: null | number;
            isFree: boolean;
        };
        CartView: {
            lines: components["schemas"]["CartLineView"][];
            /** Format: int32 */
            itemsCount: number;
            /** Format: double */
            subtotal: number;
            /** Format: double */
            discount: number;
            /** Format: double */
            discountedSubtotal: number;
            shipping?: null | components["schemas"]["CartShippingView"];
            freeShipping?: null | components["schemas"]["FreeShippingProgress"];
            coupon?: null | components["schemas"]["CartCouponView"];
        };
        /** @enum {unknown} */
        CartWarning: "PRICE_CHANGED" | "QUANTITY_REDUCED" | "OUT_OF_STOCK" | "UNAVAILABLE";
        CategoryBody: {
            nameAr: null | string;
            nameEn: null | string;
            slug: null | string;
            /** Format: int32 */
            parentId: null | number;
            descriptionAr: null | string;
            descriptionEn: null | string;
            imageUrl: null | string;
            bannerImageUrl: null | string;
            showOnHome: boolean;
            /** Format: int32 */
            homeProductsCount: null | number;
            isActive: boolean;
            seoTitleAr: null | string;
            seoTitleEn: null | string;
            seoDescriptionAr: null | string;
            seoDescriptionEn: null | string;
        };
        CategoryCrumb: {
            /** Format: int32 */
            id: number;
            slug: string;
            name: string;
        };
        CategoryNode: {
            /** Format: int32 */
            id: number;
            nameAr: string;
            nameEn: string;
            slug: string;
            imageUrl: null | string;
            /** Format: int32 */
            displayOrder: number;
            showOnHome: boolean;
            isActive: boolean;
            /** Format: int32 */
            productCount: number;
            children: components["schemas"]["CategoryNode"][];
        };
        CategoryOrderItem: {
            /** Format: int32 */
            id: number;
            /** Format: int32 */
            parentId: null | number;
            /** Format: int32 */
            displayOrder: number;
        };
        CategoryPageAnswer: {
            category: null | components["schemas"]["CategoryPageView"];
            redirectTo: null | string;
        };
        CategoryPageChild: {
            /** Format: int32 */
            id: number;
            slug: string;
            name: string;
            imageUrl: null | string;
            /** Format: int32 */
            total: number;
        };
        CategoryPageView: {
            /** Format: int32 */
            id: number;
            slug: string;
            name: string;
            description: null | string;
            /** Format: int32 */
            total: number;
            breadcrumbs: components["schemas"]["CategoryCrumb"][];
            children: components["schemas"]["CategoryPageChild"][];
            seo: components["schemas"]["CategorySeo"];
        };
        CategoryReport: {
            range: components["schemas"]["DateRange"];
            rows: components["schemas"]["MainCategorySales"][];
            total: components["schemas"]["SoldPieces"];
        };
        CategorySales: {
            /** Format: int32 */
            id: number;
            nameAr: string;
            nameEn: string;
            isDeleted: boolean;
            /** Format: int32 */
            pieces: number;
            /** Format: double */
            revenue: number;
        };
        CategorySeo: {
            title: null | string;
            description: null | string;
        };
        CategoryView: {
            /** Format: int32 */
            id: number;
            /** Format: int32 */
            parentId: null | number;
            nameAr: string;
            nameEn: string;
            slug: string;
            descriptionAr: null | string;
            descriptionEn: null | string;
            imageUrl: null | string;
            bannerImageUrl: null | string;
            /** Format: int32 */
            displayOrder: number;
            showOnHome: boolean;
            /** Format: int32 */
            homeProductsCount: number;
            isActive: boolean;
            seoTitleAr: null | string;
            seoTitleEn: null | string;
            seoDescriptionAr: null | string;
            seoDescriptionEn: null | string;
        };
        ChangeFirstPassword: {
            challengeToken: string;
            newPassword: string;
        };
        ChangeOrderStatusBody: {
            status: components["schemas"]["OrderStatus"];
            version: string;
            cancelReason?: null | components["schemas"]["CancelReason"];
            note?: null | string;
        };
        ChangePassword: {
            currentPassword: string;
            newPassword: string;
        };
        /** @enum {unknown} */
        CheckoutBlock: "TOO_MANY_OPEN_ORDERS" | "COD_LIMIT_EXCEEDED";
        CheckoutShipping: {
            /** Format: double */
            fee: number;
            /** Format: int32 */
            deliveryDaysMin: number;
            /** Format: int32 */
            deliveryDaysMax: number;
            isFree?: boolean;
        };
        CheckoutView: {
            lines: components["schemas"]["CartLineView"][];
            leftOut: components["schemas"]["CartLineView"][];
            /** Format: int32 */
            itemsCount: number;
            /** Format: double */
            subtotal: number;
            /** Format: double */
            discount: number;
            shipping: null | components["schemas"]["CheckoutShipping"];
            /** Format: double */
            total: null | number;
            freeShipping: null | components["schemas"]["FreeShippingProgress"];
            blockedBy: null | components["schemas"]["CheckoutBlock"];
            /** Format: double */
            maxTotal: null | number;
            coupon: null | components["schemas"]["CartCouponView"];
        };
        ChosenCategory: {
            /** Format: int32 */
            id: number;
            nameAr: string;
            nameEn: string;
            parentNameAr: null | string;
            parentNameEn: null | string;
            isDeleted: boolean;
        };
        ChosenCustomer: {
            /** Format: int32 */
            id: number;
            name: string;
        };
        ChosenProduct: {
            /** Format: int32 */
            id: number;
            nameAr: null | string;
            nameEn: null | string;
            isDeleted: boolean;
        };
        CodeSent: {
            challengeId: string;
            /** Format: int32 */
            resendAfterSeconds: number;
            /** Format: int32 */
            expiresInSeconds: number;
        };
        ConfirmAlert: {
            /** Format: int32 */
            variantId: number;
            challengeId: string;
            code: string;
            locale: components["schemas"]["Language"];
        };
        ConfirmPhone: {
            challengeId: string;
            code: string;
        };
        ConfirmTwoFactorSetup: {
            code: string;
            challengeToken?: null | string;
        };
        /** @enum {unknown} */
        ContactEmailState: "Waiting" | "Sent" | "Failed" | "NoAddress";
        /** @enum {unknown} */
        ContactMessageStatus: "New" | "InProgress" | "Replied" | "Closed" | "Spam";
        /** @enum {unknown} */
        ContactMessageType: "Inquiry" | "Complaint" | "OrderIssue" | "Other";
        ContactSettings: {
            brandEmail: null | string;
            addressAr: null | string;
            addressEn: null | string;
            mapUrl: null | string;
            workingHoursAr: null | string;
            workingHoursEn: null | string;
            /** Format: int32 */
            version: number;
            /** Format: date-time */
            savedAt: null | string;
            savedBy: null | string;
        };
        CorrectDeliveryBody: {
            recipientName: string;
            recipientPhone: string;
            address: components["schemas"]["AddressInput"];
            /** Format: double */
            seenTotal: number;
            version: string;
        };
        CountFigure: {
            /** Format: int32 */
            value: number;
            /** Format: int32 */
            previous: number;
        };
        CouponCodeRow: {
            code: string;
            /** Format: int32 */
            orderId: null | number;
            orderNumber: null | string;
        };
        CouponDay: {
            /** Format: date */
            date: string;
            /** Format: int32 */
            uses: number;
        };
        /** @enum {unknown} */
        CouponProblem: "COUPON_INVALID" | "COUPON_NOT_STARTED" | "COUPON_EXPIRED" | "COUPON_USED_UP" | "COUPON_NOT_APPLICABLE" | "COUPON_MIN_SUBTOTAL" | "COUPON_MIN_ITEMS" | "COUPON_DELIVERY_FREE" | "COUPON_NOT_FOR_YOU" | "COUPON_FIRST_ORDER_ONLY" | "COUPON_CUSTOMER_LIMIT";
        /** @enum {unknown} */
        CouponRemoval: "Deleted" | "Archived";
        CouponReport: {
            /** Format: int32 */
            uses: number;
            /** Format: int32 */
            customers: number;
            /** Format: double */
            discountTotal: number;
            /** Format: double */
            shippingDiscountTotal: number;
            /** Format: double */
            revenue: number;
            /** Format: double */
            averageOrder: null | number;
            /** Format: int32 */
            cancelledOrders: number;
            /** Format: int32 */
            returnedOrders: number;
            usesPerDay: components["schemas"]["CouponDay"][];
        };
        CouponRow: {
            /** Format: int32 */
            id: number;
            name: string;
            code: null | string;
            codePrefix: null | string;
            /** Format: int32 */
            codesCount: number;
            type: components["schemas"]["CouponType"];
            /** Format: double */
            value: null | number;
            /** Format: double */
            maxDiscount: null | number;
            status: components["schemas"]["CouponStatus"];
            isActive: boolean;
            /** Format: date-time */
            startsAt: string;
            /** Format: date-time */
            endsAt: null | string;
            /** Format: int32 */
            uses: number;
            /** Format: int32 */
            usageLimit: null | number;
            /** Format: double */
            discountTotal: number;
            /** Format: double */
            revenue: number;
            version: string;
        };
        CouponSales: {
            /** Format: int32 */
            id: null | number;
            code: null | string;
            /** Format: int32 */
            orders: number;
            /** Format: double */
            discount: number;
            /** Format: double */
            waivedDelivery: number;
            /** Format: double */
            revenue: number;
        };
        CouponSalesReport: {
            range: components["schemas"]["DateRange"];
            rows: components["schemas"]["CouponSales"][];
            total: components["schemas"]["CouponSalesTotal"];
        };
        CouponSalesTotal: {
            /** Format: int32 */
            orders: number;
            /** Format: double */
            discount: number;
            /** Format: double */
            waivedDelivery: number;
            /** Format: double */
            revenue: number;
        };
        /** @enum {unknown} */
        CouponScope: "All" | "Categories" | "Products";
        /** @enum {unknown} */
        CouponSort: "Newest" | "EndsSoon" | "MostUsed";
        /** @enum {unknown} */
        CouponStatus: "Active" | "Scheduled" | "Expired" | "Exhausted" | "Disabled" | "Archived";
        /** @enum {unknown} */
        CouponType: "Percentage" | "FixedAmount" | "FreeShipping";
        CouponUseRow: {
            /** Format: int32 */
            orderId: number;
            orderNumber: string;
            customerName: null | string;
            /** Format: date-time */
            placedAt: string;
            code: string;
            /** Format: double */
            discount: number;
            /** Format: double */
            shippingDiscount: number;
            orderStatus: components["schemas"]["OrderStatus"];
        };
        CouponView: {
            /** Format: int32 */
            id: number;
            name: string;
            code: null | string;
            codePrefix: null | string;
            /** Format: int32 */
            codesCount: number;
            titleAr: null | string;
            titleEn: null | string;
            descriptionAr: null | string;
            descriptionEn: null | string;
            type: components["schemas"]["CouponType"];
            /** Format: double */
            value: null | number;
            /** Format: double */
            maxDiscount: null | number;
            /** Format: double */
            minSubtotal: null | number;
            /** Format: int32 */
            minItems: null | number;
            /** Format: date-time */
            startsAt: string;
            /** Format: date-time */
            endsAt: null | string;
            /** Format: int32 */
            usageLimit: null | number;
            /** Format: int32 */
            perCustomerLimit: null | number;
            firstOrderOnly: boolean;
            excludeSaleItems: boolean;
            scope: components["schemas"]["CouponScope"];
            categories: components["schemas"]["ChosenCategory"][];
            products: components["schemas"]["ChosenProduct"][];
            excludedProducts: components["schemas"]["ChosenProduct"][];
            onlyChosenCustomers: boolean;
            customers: components["schemas"]["ChosenCustomer"][];
            isActive: boolean;
            status: components["schemas"]["CouponStatus"];
            /** Format: int32 */
            uses: number;
            isUsed: boolean;
            version: string;
        };
        CreateAdmin: {
            email: string;
            fullName: string;
            role: components["schemas"]["AdminRole"];
            temporaryPassword: string;
        };
        CreateCoupon: {
            code?: null | string;
            codePrefix?: null | string;
            /** Format: int32 */
            codesCount?: null | number;
            name: null | string;
            titleAr?: null | string;
            titleEn?: null | string;
            descriptionAr?: null | string;
            descriptionEn?: null | string;
            type: components["schemas"]["CouponType"];
            /** Format: double */
            value?: null | number;
            /** Format: double */
            maxDiscount?: null | number;
            /** Format: double */
            minSubtotal?: null | number;
            /** Format: int32 */
            minItems?: null | number;
            /** Format: date-time */
            startsAt: string;
            /** Format: date-time */
            endsAt?: null | string;
            /** Format: int32 */
            usageLimit?: null | number;
            /** Format: int32 */
            perCustomerLimit?: null | number;
            firstOrderOnly?: boolean;
            excludeSaleItems?: boolean;
            scope: components["schemas"]["CouponScope"];
            categoryIds?: null | number[];
            productIds?: null | number[];
            excludedProductIds?: null | number[];
            onlyChosenCustomers?: boolean;
            customerIds?: null | number[];
            isActive?: boolean;
        };
        CustomerCouponUse: {
            /** Format: int32 */
            couponId: number;
            code: string;
            /** Format: int32 */
            orderId: number;
            orderNumber: string;
            /** Format: date-time */
            placedAt: string;
            status: components["schemas"]["OrderStatus"];
            /** Format: double */
            discount: number;
        };
        CustomerProfile: {
            fullName: string;
            phone: string;
            /** Format: date */
            dateOfBirth: string;
            gender: components["schemas"]["Gender"];
            email: null | string;
            preferredLocale: components["schemas"]["Language"];
        };
        /**
         * @default Newest
         * @enum {unknown}
         */
        CustomerSort: "Newest" | "Name" | "MostOrders" | "MostSpent" | "LastOrder";
        DateRange: {
            /** Format: date */
            from: string;
            /** Format: date */
            to: string;
        };
        /** @enum {unknown} */
        DayGroup: "Day" | "Week" | "Month";
        DeleteAccount: {
            challengeId: string;
            code: string;
        };
        DeletedCoupon: {
            result: components["schemas"]["CouponRemoval"];
        };
        DeliveryQuote: {
            /** Format: double */
            shippingFee: number;
            /** Format: double */
            total: number;
        };
        DescribeImageBody: {
            altAr: null | string;
            altEn: null | string;
            /** Format: int32 */
            colorId: null | number;
        };
        DisableTwoFactor: {
            code?: null | string;
            recoveryCode?: null | string;
        };
        ExportCustomers: {
            q?: null | string;
            gender?: null | components["schemas"]["Gender"];
            /** Format: int32 */
            ageFrom?: null | number;
            /** Format: int32 */
            ageTo?: null | number;
            hasOrders?: null | boolean;
            isBlocked?: null | boolean;
            /** Format: date */
            registeredFrom?: null | string;
            /** Format: date */
            registeredTo?: null | string;
        };
        ExportOrders: {
            status?: null | components["schemas"]["OrderStatus"];
            late?: null | boolean;
            /** Format: date */
            from?: null | string;
            /** Format: date */
            to?: null | string;
            /** Format: int32 */
            governorateId?: null | number;
            q?: null | string;
        };
        ExportReport: {
            report: components["schemas"]["ReportKind"];
            period: components["schemas"]["PeriodChoice"];
            /** Format: date */
            from?: null | string;
            /** Format: date */
            to?: null | string;
            groupBy?: null | components["schemas"]["DayGroup"];
        };
        FacetCategory: {
            slug: string;
            name: string;
            /** Format: int32 */
            count: number;
            parent: null | string;
        };
        FacetColor: {
            slug: string;
            name: string;
            hex: string;
            /** Format: int32 */
            count: number;
        };
        FacetOption: {
            slug: string;
            name: string;
            /** Format: int32 */
            count: number;
        };
        FacetPrice: {
            /** Format: double */
            min: number;
            /** Format: double */
            max: number;
        };
        FacetSize: {
            code: string;
            /** Format: int32 */
            count: number;
        };
        FeatureReviewBody: {
            isFeatured: boolean;
            version: string;
        };
        FindCustomers: {
            q: null | string;
        };
        FoundCustomer: {
            /** Format: int32 */
            id: number;
            name: string;
            phone: string;
            isBlocked: boolean;
        };
        FreeCouponCode: {
            code: string;
        };
        FreeShippingProgress: {
            /** Format: double */
            threshold: number;
            /** Format: double */
            remaining: number;
        };
        /** @enum {unknown} */
        Gender: "Female" | "Male";
        GovernorateInput: {
            /** Format: int32 */
            id: number;
            /** Format: double */
            shippingFee: null | number;
            /** Format: int32 */
            deliveryDaysMin: null | number;
            /** Format: int32 */
            deliveryDaysMax: null | number;
            isActive: boolean;
        };
        GovernorateReport: {
            range: components["schemas"]["DateRange"];
            rows: components["schemas"]["GovernorateSales"][];
            total: components["schemas"]["GovernorateTotal"];
        };
        GovernorateSales: {
            /** Format: int32 */
            id: number;
            nameAr: string;
            nameEn: string;
            /** Format: int32 */
            orders: number;
            /** Format: double */
            revenue: number;
            /** Format: double */
            deliveryFees: number;
        };
        GovernorateTotal: {
            /** Format: int32 */
            orders: number;
            /** Format: double */
            revenue: number;
            /** Format: double */
            deliveryFees: number;
        };
        GovernorateView: {
            /** Format: int32 */
            id: number;
            nameAr: string;
            nameEn: string;
            /** Format: double */
            shippingFee: null | number;
            /** Format: int32 */
            deliveryDaysMin: null | number;
            /** Format: int32 */
            deliveryDaysMax: null | number;
            isActive: boolean;
            /** Format: int32 */
            displayOrder: number;
        };
        Health: {
            status: components["schemas"]["HealthStatus"];
            entries: {
                [key: string]: components["schemas"]["HealthEntry"];
            };
        };
        HealthEntry: {
            status: components["schemas"]["HealthStatus"];
        };
        /** @enum {unknown} */
        HealthStatus: "Unhealthy" | "Degraded" | "Healthy";
        HomeCategory: {
            /** Format: int32 */
            id: number;
            slug: string;
            name: string;
        };
        HomeCategoryRow: {
            category: components["schemas"]["HomeCategory"];
            products: components["schemas"]["ProductCardView"][];
            /** Format: int32 */
            total: number;
        };
        HomeCategoryTile: {
            /** Format: int32 */
            id: number;
            slug: string;
            name: string;
            imageUrl: null | string;
            /** Format: int32 */
            total: number;
        };
        HomeSectionContent: {
            type: components["schemas"]["HomeSectionType"];
            title: null | string;
            subtitle: null | string;
            imageUrl: null | string;
            buttonText: null | string;
            buttonLink: null | string;
            products?: null | components["schemas"]["ProductCardView"][];
            rows?: null | components["schemas"]["HomeCategoryRow"][];
            tiles?: null | components["schemas"]["HomeCategoryTile"][];
            reviews?: null | components["schemas"]["PublicReview"][];
        };
        HomeSectionInput: {
            /** Format: int32 */
            id: number;
            isVisible: boolean;
            version: string;
            titleAr: null | string;
            titleEn: null | string;
            subtitleAr: null | string;
            subtitleEn: null | string;
            imageUrl: null | string;
            buttonTextAr: null | string;
            buttonTextEn: null | string;
            buttonLink: null | string;
            /** Format: int32 */
            itemCount: null | number;
        };
        HomeSectionsSettings: {
            sections: components["schemas"]["HomeSectionView"][];
            /** Format: date-time */
            savedAt: null | string;
            savedBy: null | string;
        };
        /** @enum {unknown} */
        HomeSectionType: "Hero" | "BestSellers" | "CategoryRows" | "NewIn" | "CustomerReviews" | "PromoBand" | "Newsletter" | "CategoryTiles";
        HomeSectionView: {
            /** Format: int32 */
            id: number;
            type: components["schemas"]["HomeSectionType"];
            isVisible: boolean;
            /** Format: int32 */
            displayOrder: number;
            titleAr: null | string;
            titleEn: null | string;
            subtitleAr: null | string;
            subtitleEn: null | string;
            imageUrl: null | string;
            buttonTextAr: null | string;
            buttonTextEn: null | string;
            buttonLink: null | string;
            /** Format: int32 */
            itemCount: null | number;
            version: string;
        };
        HomeView: {
            sections: components["schemas"]["HomeSectionContent"][];
        };
        /** Format: binary */
        IFormFile: string;
        IFormFileCollection: components["schemas"]["IFormFile"][];
        ImportLists: {
            favorites: number[];
            cart: components["schemas"]["ShopperLine"][];
        };
        JoinNewsletter: {
            phone: null | string;
            locale: string;
        };
        JsonElement: unknown;
        /** @enum {unknown} */
        Language: "Ar" | "En";
        ListCustomers: {
            q?: null | string;
            gender?: null | components["schemas"]["Gender"];
            /** Format: int32 */
            ageFrom?: null | number;
            /** Format: int32 */
            ageTo?: null | number;
            hasOrders?: null | boolean;
            isBlocked?: null | boolean;
            /** Format: date */
            registeredFrom?: null | string;
            /** Format: date */
            registeredTo?: null | string;
            sort?: components["schemas"]["CustomerSort"];
            /**
             * Format: int32
             * @default 1
             */
            page: number;
            /**
             * Format: int32
             * @default 24
             */
            pageSize: number;
        };
        Login: {
            email: string;
            password: string;
        };
        LogSearchBody: {
            q: null | string;
        };
        LookupBody: {
            nameAr: null | string;
            nameEn: null | string;
            slug: null | string;
            isActive: boolean;
            hex: null | string;
            /** Format: int32 */
            minAge: null | number;
            /** Format: int32 */
            maxAge: null | number;
            code: null | string;
            group: null | components["schemas"]["SizeGroup"];
        };
        LookupOrderBody: {
            ids: number[];
        };
        LookupView: {
            /** Format: int32 */
            id: number;
            nameAr: null | string;
            nameEn: null | string;
            slug: null | string;
            isActive: boolean;
            /** Format: int32 */
            displayOrder: number;
            hex: null | string;
            /** Format: int32 */
            minAge: null | number;
            /** Format: int32 */
            maxAge: null | number;
            code: null | string;
            group: null | components["schemas"]["SizeGroup"];
            /** Format: int32 */
            productCount: number;
        };
        LowStockItem: {
            /** Format: int32 */
            variantId: number;
            /** Format: int32 */
            productId: number;
            productNameAr: null | string;
            productNameEn: null | string;
            productStatus: components["schemas"]["ProductStatus"];
            sku: null | string;
            /** Format: int32 */
            colorId: null | number;
            colorNameAr: null | string;
            colorNameEn: null | string;
            /** Format: int32 */
            sizeId: null | number;
            sizeCode: null | string;
            /** Format: int32 */
            stockQuantity: number;
        };
        MainCategorySales: {
            /** Format: int32 */
            id: number;
            nameAr: string;
            nameEn: string;
            isDeleted: boolean;
            /** Format: int32 */
            pieces: number;
            /** Format: double */
            revenue: number;
            children: components["schemas"]["CategorySales"][];
        };
        MarkCartSeen: {
            lines: components["schemas"]["SeenLine"][];
        };
        MessageCounts: {
            /** Format: int32 */
            new: number;
            /** Format: int32 */
            inProgress: number;
            /** Format: int32 */
            replied: number;
            /** Format: int32 */
            closed: number;
            /** Format: int32 */
            spam: number;
            emailsFail: boolean;
        };
        MyOrderDelivery: {
            recipientName: null | string;
            recipientPhone: null | string;
            governorate: string;
            city: null | string;
            area: null | string;
            street: null | string;
            building: null | string;
            floor: null | string;
            apartment: null | string;
            landmark: null | string;
            extraPhone: null | string;
        };
        MyOrderItem: {
            /** Format: int32 */
            variantId: number;
            name: string;
            color: null | string;
            size: null | string;
            imageUrl: null | string;
            /** Format: double */
            unitPrice: number;
            /** Format: int32 */
            quantity: number;
            /** Format: double */
            lineTotal: number;
            returned: boolean;
            /** Format: double */
            discount: number;
        };
        MyOrderListItem: {
            orderNumber: string;
            status: components["schemas"]["OrderStatus"];
            /** Format: date-time */
            placedAt: string;
            /** Format: double */
            total: number;
            /** Format: int32 */
            itemsCount: number;
            images: string[];
        };
        MyOrderStep: {
            status: components["schemas"]["OrderStatus"];
            /** Format: date-time */
            at: string;
        };
        MyOrderView: {
            orderNumber: string;
            status: components["schemas"]["OrderStatus"];
            /** Format: date-time */
            placedAt: string;
            items: components["schemas"]["MyOrderItem"][];
            delivery: components["schemas"]["MyOrderDelivery"];
            /** Format: int32 */
            itemsCount: number;
            /** Format: double */
            subtotal: number;
            /** Format: double */
            shippingFee: number;
            /** Format: double */
            total: number;
            /** Format: double */
            amountToCollect: number;
            note: null | string;
            timeline: components["schemas"]["MyOrderStep"][];
            canCancel: boolean;
            /** Format: double */
            discount: number;
            couponCode: null | string;
            freeShippingByCoupon: boolean;
            toRate: components["schemas"]["ProductToRate"][];
        };
        MyReviewedProduct: {
            /** Format: int32 */
            id: number;
            name: string;
            imageUrl: null | string;
            slug: null | string;
        };
        MyReviewListItem: {
            product: components["schemas"]["MyReviewedProduct"];
            review: components["schemas"]["MyReviewView"];
        };
        MyReviewState: {
            review: null | components["schemas"]["MyReviewView"];
            name: null | string;
        };
        /** @enum {unknown} */
        MyReviewStatus: "PENDING" | "PUBLISHED" | "NOT_PUBLISHED" | "COUNTED";
        MyReviewView: {
            /** Format: int32 */
            rating: number;
            comment: null | string;
            status: components["schemas"]["MyReviewStatus"];
            name: string;
            /** Format: date-time */
            sentAt: string;
            isVerified: boolean;
        };
        NewRecoveryCodes: {
            recoveryCodes: string[];
        };
        /** @enum {unknown} */
        NotificationFailure: "NoWhatsApp" | "Refused" | "GivenUp";
        /** @enum {unknown} */
        NotificationState: "Waiting" | "Sending" | "Sent" | "Arrived" | "Failed" | "Outdated";
        /** @enum {unknown} */
        OrderActorType: "Customer" | "Admin";
        OrderCounts: {
            byStatus: {
                [key: string]: number;
            };
            /** Format: int32 */
            late: number;
            /** Format: int32 */
            newestId: null | number;
        };
        OrderedProduct: {
            /** Format: int32 */
            id: number;
            nameAr: null | string;
            nameEn: null | string;
            slug: string;
            status: components["schemas"]["ProductStatus"];
            /** Format: double */
            price: number;
            /** Format: int32 */
            categoryId: number;
            isBestSeller: boolean;
            cover: null | components["schemas"]["ProductImageView"];
        };
        /** @enum {unknown} */
        OrderEventKind: "Placed" | "StatusChanged" | "LinesReturned" | "DeliveryCorrected";
        OrderGovernorate: {
            /** Format: int32 */
            id: number;
            nameAr: string;
            nameEn: string;
        };
        OrderingCustomer: {
            /** Format: int32 */
            id: number;
            isBlocked: boolean;
        };
        /** @enum {unknown} */
        OrderNotificationType: "Placed" | "Confirmed" | "Shipped" | "Delivered" | "Cancelled";
        OrderPrintView: {
            order: components["schemas"]["PrintableOrder"];
            qrCode: string;
        };
        OrderRecipient: {
            name: string;
            phone: string;
        };
        /** @enum {unknown} */
        OrderStatus: "Pending" | "Confirmed" | "Preparing" | "Shipped" | "Delivered" | "Cancelled" | "Returned";
        OverviewOrders: {
            range: components["schemas"]["DateRange"];
            /** Format: date-time */
            takenAt: string;
            isComparedUntilNow: boolean;
            placed: components["schemas"]["CountFigure"];
        };
        OverviewSales: {
            range: components["schemas"]["DateRange"];
            /** Format: date-time */
            takenAt: string;
            isComparedUntilNow: boolean;
            delivered: components["schemas"]["AmountFigure"];
            /** Format: double */
            expected: number;
            deliveredOrders: components["schemas"]["CountFigure"];
            averageOrder: components["schemas"]["AverageFigure"];
            newCustomers: components["schemas"]["CountFigure"];
            chart: components["schemas"]["SalesChart"];
        };
        OverviewTop: {
            range: components["schemas"]["DateRange"];
            products: components["schemas"]["TopProduct"][];
            coupons: components["schemas"]["TopCoupon"][];
        };
        PageDetails: {
            key: string;
            draft: components["schemas"]["PageDraft"];
            /** Format: date-time */
            savedAt: null | string;
            savedBy: null | string;
            /** Format: date-time */
            publishedAt: null | string;
            publishedBy: null | string;
            hasUnpublishedChanges: boolean;
            version: string;
        };
        PagedListOfAdminCustomerRow: {
            items: components["schemas"]["AdminCustomerRow"][];
            /** Format: int32 */
            page: number;
            /** Format: int32 */
            pageSize: number;
            /** Format: int32 */
            total: number;
        };
        PagedListOfAdminDetails: {
            items: components["schemas"]["AdminDetails"][];
            /** Format: int32 */
            page: number;
            /** Format: int32 */
            pageSize: number;
            /** Format: int32 */
            total: number;
        };
        PagedListOfAdminMessageRow: {
            items: components["schemas"]["AdminMessageRow"][];
            /** Format: int32 */
            page: number;
            /** Format: int32 */
            pageSize: number;
            /** Format: int32 */
            total: number;
        };
        PagedListOfAdminOrderRow: {
            items: components["schemas"]["AdminOrderRow"][];
            /** Format: int32 */
            page: number;
            /** Format: int32 */
            pageSize: number;
            /** Format: int32 */
            total: number;
        };
        PagedListOfAdminReviewView: {
            items: components["schemas"]["AdminReviewView"][];
            /** Format: int32 */
            page: number;
            /** Format: int32 */
            pageSize: number;
            /** Format: int32 */
            total: number;
        };
        PagedListOfAuditEntry: {
            items: components["schemas"]["AuditEntry"][];
            /** Format: int32 */
            page: number;
            /** Format: int32 */
            pageSize: number;
            /** Format: int32 */
            total: number;
        };
        PagedListOfCouponCodeRow: {
            items: components["schemas"]["CouponCodeRow"][];
            /** Format: int32 */
            page: number;
            /** Format: int32 */
            pageSize: number;
            /** Format: int32 */
            total: number;
        };
        PagedListOfCouponRow: {
            items: components["schemas"]["CouponRow"][];
            /** Format: int32 */
            page: number;
            /** Format: int32 */
            pageSize: number;
            /** Format: int32 */
            total: number;
        };
        PagedListOfCouponUseRow: {
            items: components["schemas"]["CouponUseRow"][];
            /** Format: int32 */
            page: number;
            /** Format: int32 */
            pageSize: number;
            /** Format: int32 */
            total: number;
        };
        PagedListOfCustomerCouponUse: {
            items: components["schemas"]["CustomerCouponUse"][];
            /** Format: int32 */
            page: number;
            /** Format: int32 */
            pageSize: number;
            /** Format: int32 */
            total: number;
        };
        PagedListOfLowStockItem: {
            items: components["schemas"]["LowStockItem"][];
            /** Format: int32 */
            page: number;
            /** Format: int32 */
            pageSize: number;
            /** Format: int32 */
            total: number;
        };
        PagedListOfMyOrderListItem: {
            items: components["schemas"]["MyOrderListItem"][];
            /** Format: int32 */
            page: number;
            /** Format: int32 */
            pageSize: number;
            /** Format: int32 */
            total: number;
        };
        PagedListOfMyReviewListItem: {
            items: components["schemas"]["MyReviewListItem"][];
            /** Format: int32 */
            page: number;
            /** Format: int32 */
            pageSize: number;
            /** Format: int32 */
            total: number;
        };
        PagedListOfProductCardView: {
            items: components["schemas"]["ProductCardView"][];
            /** Format: int32 */
            page: number;
            /** Format: int32 */
            pageSize: number;
            /** Format: int32 */
            total: number;
        };
        PagedListOfProductListItem: {
            items: components["schemas"]["ProductListItem"][];
            /** Format: int32 */
            page: number;
            /** Format: int32 */
            pageSize: number;
            /** Format: int32 */
            total: number;
        };
        PagedListOfStockMovementView: {
            items: components["schemas"]["StockMovementView"][];
            /** Format: int32 */
            page: number;
            /** Format: int32 */
            pageSize: number;
            /** Format: int32 */
            total: number;
        };
        PageDraft: {
            titleAr: null | string;
            titleEn: null | string;
            bodyHtmlAr: null | string;
            bodyHtmlEn: null | string;
            bodyJsonAr: null | string;
            bodyJsonEn: null | string;
            heroImageUrl: null | string;
            seoTitleAr: null | string;
            seoTitleEn: null | string;
            seoDescriptionAr: null | string;
            seoDescriptionEn: null | string;
        };
        PageSummary: {
            key: string;
            /** Format: date-time */
            publishedAt: null | string;
            hasUnpublishedChanges: boolean;
        };
        /** @enum {unknown} */
        PeriodChoice: "Today" | "Last7" | "Last30" | "ThisMonth" | "Custom";
        PhoneInput: {
            /** Format: int32 */
            id: null | number;
            labelAr: string;
            labelEn: string;
            number: string;
            isWhatsApp: boolean;
            isPrimaryWhatsApp: boolean;
        };
        PhoneView: {
            /** Format: int32 */
            id: number;
            labelAr: string;
            labelEn: string;
            number: string;
            isWhatsApp: boolean;
            isPrimaryWhatsApp: boolean;
            /** Format: int32 */
            displayOrder: number;
        };
        Ping: {
            version: string;
            /** Format: date-time */
            time: string;
        };
        PlacedOrder: {
            orderNumber: string;
            /** Format: double */
            total: number;
        };
        PlaceOrderBody: {
            seen: components["schemas"]["SeenQuote"];
            /** Format: uuid */
            idempotencyKey: string;
            /** Format: int32 */
            addressId?: null | number;
            address?: null | components["schemas"]["AddressInput"];
            recipient?: null | components["schemas"]["OrderRecipient"];
            note?: null | string;
        };
        PopularSearchesBody: {
            items: components["schemas"]["PopularSearchText"][];
        };
        PopularSearchText: {
            textAr: string;
            textEn: string;
        };
        PrintableOrder: {
            number: string;
            status: components["schemas"]["OrderStatus"];
            /** Format: date-time */
            placedAt: string;
            customer: null | components["schemas"]["PrintCustomer"];
            delivery: components["schemas"]["PrintDelivery"];
            items: components["schemas"]["PrintItem"][];
            /** Format: double */
            subtotal: number;
            /** Format: double */
            shippingFee: number;
            /** Format: double */
            total: number;
            /** Format: double */
            amountToCollect: number;
            /** Format: double */
            discount: number;
            /** Format: double */
            shippingDiscount: number;
            coupon: null | components["schemas"]["AdminOrderCoupon"];
        };
        PrintCustomer: {
            name: null | string;
            phone: null | string;
        };
        PrintDelivery: {
            recipientName: null | string;
            recipientPhone: null | string;
            governorateNameAr: string;
            city: null | string;
            area: null | string;
            street: null | string;
            building: null | string;
            floor: null | string;
            apartment: null | string;
            landmark: null | string;
            extraPhone: null | string;
        };
        PrintItem: {
            /** Format: int32 */
            id: number;
            productNameAr: string;
            sku: string;
            colorNameAr: null | string;
            sizeCode: null | string;
            /** Format: int32 */
            quantity: number;
            /** Format: double */
            unitPrice: number;
            /** Format: double */
            lineTotal: number;
            /** Format: date-time */
            returnedAt: null | string;
            /** Format: double */
            discount: number;
        };
        Problem: {
            type?: string;
            title: string;
            /** Format: int32 */
            status: number;
            detail?: null | string;
            instance?: null | string;
            code: string;
            traceId: string;
            errors?: null | {
                [key: string]: string[];
            };
            /** Format: date-time */
            lockoutEndsAt?: null | string;
            missing?: null | string[];
            /** Format: int32 */
            productCount?: null | number;
            /** Format: int32 */
            retryAfterSeconds?: null | number;
            /** Format: int32 */
            attemptsLeft?: null | number;
            /** Format: double */
            remaining?: null | number;
        };
        ProblemBody: {
            /** @description Which website it happened on. */
            app: components["schemas"]["Website"];
            /** @description How it was noticed. */
            kind: components["schemas"]["ProblemKind"];
            /** @description The text of the error. */
            message: string;
            /** @description Its stack as the browser writes it. Only places in script files are read. */
            stack: null | string;
            /** @description The pattern of the page, such as /ar/account/orders/[number]. */
            page: string;
            /** @description The commit the page was built from. */
            release: string;
        };
        ProblemDetails: {
            type?: null | string;
            title?: null | string;
            /** Format: int32 */
            status?: null | number;
            detail?: null | string;
            instance?: null | string;
        };
        /** @enum {unknown} */
        ProblemKind: "Script" | "Promise" | "Page" | "Server";
        ProductAlternates: {
            ar: string;
            en: string;
        };
        /** @enum {unknown} */
        ProductBadge: "SoldOut" | "Sale" | "LowStock" | "New" | "BestSeller";
        ProductBody: {
            nameAr: null | string;
            nameEn: null | string;
            slug: null | string;
            shortDescriptionAr: null | string;
            shortDescriptionEn: null | string;
            descriptionHtmlAr: null | string;
            descriptionHtmlEn: null | string;
            /** Format: int32 */
            categoryId: number;
            /** Format: int32 */
            productTypeId: number;
            /** Format: int32 */
            ageGroupId: number;
            /** Format: int32 */
            materialId: null | number;
            /** Format: int32 */
            fitId: null | number;
            /** Format: int32 */
            seasonId: null | number;
            /** Format: double */
            price: number;
            /** Format: double */
            compareAtPrice: null | number;
            /** Format: double */
            costPrice: null | number;
            /** Format: date */
            newUntil: null | string;
            careAr: null | string;
            careEn: null | string;
            modelInfoAr: null | string;
            modelInfoEn: null | string;
            videoUrl: null | string;
            /** Format: int32 */
            weightGrams: null | number;
            searchKeywordsAr: null | string;
            searchKeywordsEn: null | string;
            seoTitleAr: null | string;
            seoTitleEn: null | string;
            seoDescriptionAr: null | string;
            seoDescriptionEn: null | string;
            tagIds: null | number[];
            occasionIds: null | number[];
            rowVersion: null | string;
        };
        ProductCardView: {
            /** Format: int32 */
            id: number;
            slug: string;
            name: string;
            categoryName: string;
            /** Format: double */
            price: number;
            /** Format: double */
            compareAtPrice: null | number;
            /** Format: int32 */
            discountPercent: null | number;
            images: components["schemas"]["CardImage"][];
            colors: components["schemas"]["CardColor"][];
            /** Format: int32 */
            moreColors: number;
            /** Format: double */
            ratingAverage: number;
            /** Format: int32 */
            ratingCount: number;
            badges: components["schemas"]["ProductBadge"][];
            /** Format: int32 */
            lowStockLeft: null | number;
            inStock: boolean;
            hasVariants: boolean;
            /** Format: int32 */
            defaultVariantId: null | number;
        };
        ProductDelivery: {
            /** Format: int32 */
            minDays: number;
            /** Format: int32 */
            maxDays: number;
        };
        ProductDetailAnswer: {
            product: null | components["schemas"]["ProductDetailView"];
            redirectTo: null | string;
        };
        ProductDetailColor: {
            /** Format: int32 */
            id: number;
            name: string;
            hex: string;
        };
        ProductDetailImage: {
            url: string;
            /** Format: int32 */
            width: number;
            /** Format: int32 */
            height: number;
            lqip: string;
            alt: null | string;
            /** Format: int32 */
            colorId: null | number;
        };
        ProductDetailSize: {
            /** Format: int32 */
            id: number;
            code: string;
        };
        ProductDetailTag: {
            slug: string;
            name: string;
        };
        ProductDetailVariant: {
            /** Format: int32 */
            id: number;
            /** Format: int32 */
            colorId: null | number;
            /** Format: int32 */
            sizeId: null | number;
            /** Format: double */
            price: number;
            stock: components["schemas"]["VariantStockStatus"];
            /** Format: int32 */
            lowStockCount?: null | number;
        };
        ProductDetailView: {
            /** Format: int32 */
            id: number;
            slug: string;
            name: string;
            shortDescription: null | string;
            descriptionHtml: null | string;
            category: components["schemas"]["CategoryCrumb"];
            breadcrumbs: components["schemas"]["CategoryCrumb"][];
            /** Format: double */
            price: number;
            /** Format: double */
            compareAtPrice: null | number;
            /** Format: int32 */
            discountPercent: null | number;
            currency: string;
            images: components["schemas"]["ProductDetailImage"][];
            videoUrl: null | string;
            colors: components["schemas"]["ProductDetailColor"][];
            sizes: components["schemas"]["ProductDetailSize"][];
            variants: components["schemas"]["ProductDetailVariant"][];
            tags: components["schemas"]["ProductDetailTag"][];
            rating: components["schemas"]["ProductRating"];
            isBestSeller: boolean;
            isNew: boolean;
            seo: components["schemas"]["ProductSeo"];
            material: null | string;
            care: null | string;
            fit: null | string;
            modelInfo: null | string;
            occasions: string[];
            season: null | string;
            sizeGuide: null | components["schemas"]["ProductSizeGuide"];
            delivery: null | components["schemas"]["ProductDelivery"];
            returnSummary: null | string;
            returnPolicyUrl?: null | string;
        };
        ProductFacets: {
            /** Format: int32 */
            total: number;
            categories: components["schemas"]["FacetCategory"][];
            types: components["schemas"]["FacetOption"][];
            ages: components["schemas"]["FacetOption"][];
            colors: components["schemas"]["FacetColor"][];
            sizes: components["schemas"]["FacetSize"][];
            materials: components["schemas"]["FacetOption"][];
            occasions: components["schemas"]["FacetOption"][];
            seasons: components["schemas"]["FacetOption"][];
            fits: components["schemas"]["FacetOption"][];
            price: null | components["schemas"]["FacetPrice"];
            /** Format: int32 */
            inStock: number;
            /** Format: int32 */
            onSale: number;
            /** Format: int32 */
            isNew: number;
            /** Format: int32 */
            bestSeller: number;
            /** Format: int32 */
            rating4plus: number;
        };
        ProductImageView: {
            /** Format: int32 */
            id: number;
            url: string;
            /** Format: int32 */
            width: number;
            /** Format: int32 */
            height: number;
            widths: number[];
            lqip: string;
            altAr: null | string;
            altEn: null | string;
            /** Format: int32 */
            colorId: null | number;
            /** Format: int32 */
            displayOrder: number;
        };
        ProductListing: {
            items: components["schemas"]["ProductCardView"][];
            /** Format: int32 */
            page: number;
            /** Format: int32 */
            pageSize: number;
            /** Format: int32 */
            total: number;
            didYouMean?: null | string;
            tagName?: null | string;
        };
        ProductListItem: {
            /** Format: int32 */
            id: number;
            nameAr: null | string;
            nameEn: null | string;
            slug: string;
            status: components["schemas"]["ProductStatus"];
            /** Format: double */
            price: number;
            /** Format: double */
            compareAtPrice: null | number;
            /** Format: int32 */
            categoryId: number;
            categoryNameAr: string;
            categoryNameEn: string;
            isBestSeller: boolean;
            /** Format: int32 */
            stock: number;
            isLowStock: boolean;
            /** Format: int32 */
            variantCount: number;
            cover: null | components["schemas"]["ProductImageView"];
            /** Format: date-time */
            publishedAt: null | string;
            /** Format: date-time */
            updatedAt: string;
        };
        ProductOrderBody: {
            ids: number[];
        };
        ProductRating: {
            /** Format: double */
            average: number;
            /** Format: int32 */
            count: number;
            stars: number[];
        };
        ProductReport: {
            range: components["schemas"]["DateRange"];
            items: components["schemas"]["ProductSales"][];
            /** Format: int32 */
            page: number;
            /** Format: int32 */
            pageSize: number;
            /** Format: int32 */
            total: number;
            totals: components["schemas"]["SoldPieces"];
        };
        ProductSales: {
            /** Format: int32 */
            id: number;
            nameAr: null | string;
            nameEn: null | string;
            isDeleted: boolean;
            /** Format: int32 */
            pieces: number;
            /** Format: double */
            revenue: number;
        };
        ProductSearchBody: {
            q: string;
            /**
             * Format: int32
             * @default 1
             */
            page: number;
            /**
             * Format: int32
             * @default 24
             */
            pageSize: number;
        };
        ProductSeo: {
            title: null | string;
            description: null | string;
            ogImage: null | string;
            alternates: components["schemas"]["ProductAlternates"];
        };
        ProductSizeGuide: {
            title: string;
            table: components["schemas"]["ProductSizeGuideTable"];
            notes: null | string;
        };
        ProductSizeGuideTable: {
            columns: string[];
            rows: string[][];
        };
        /** @enum {unknown} */
        ProductSort: "Newest" | "Oldest" | "Name" | "PriceAsc" | "PriceDesc" | "StockAsc" | "Updated";
        /** @enum {unknown} */
        ProductStatus: "Draft" | "Active" | "Archived";
        /** @enum {unknown} */
        ProductStockFilter: "Low" | "Out";
        ProductToRate: {
            /** Format: int32 */
            productId: number;
            slug: string;
            name: string;
            imageUrl: null | string;
            /** Format: int32 */
            rating: null | number;
        };
        ProductVariantView: {
            /** Format: int32 */
            id: number;
            /** Format: int32 */
            colorId: null | number;
            /** Format: int32 */
            sizeId: null | number;
            sku: null | string;
            /** Format: int32 */
            stockQuantity: number;
            isActive: boolean;
        };
        ProductView: {
            /** Format: int32 */
            id: number;
            status: components["schemas"]["ProductStatus"];
            nameAr: null | string;
            nameEn: null | string;
            slug: string;
            shortDescriptionAr: null | string;
            shortDescriptionEn: null | string;
            descriptionHtmlAr: null | string;
            descriptionHtmlEn: null | string;
            /** Format: int32 */
            categoryId: number;
            /** Format: int32 */
            productTypeId: number;
            /** Format: int32 */
            ageGroupId: number;
            /** Format: int32 */
            materialId: null | number;
            /** Format: int32 */
            fitId: null | number;
            /** Format: int32 */
            seasonId: null | number;
            /** Format: double */
            price: number;
            /** Format: double */
            compareAtPrice: null | number;
            /** Format: double */
            costPrice: null | number;
            /** Format: date-time */
            publishedAt: null | string;
            /** Format: date */
            newUntil: null | string;
            isBestSeller: boolean;
            /** Format: int32 */
            displayOrder: number;
            careAr: null | string;
            careEn: null | string;
            modelInfoAr: null | string;
            modelInfoEn: null | string;
            videoUrl: null | string;
            /** Format: int32 */
            weightGrams: null | number;
            searchKeywordsAr: null | string;
            searchKeywordsEn: null | string;
            seoTitleAr: null | string;
            seoTitleEn: null | string;
            seoDescriptionAr: null | string;
            seoDescriptionEn: null | string;
            tagIds: number[];
            occasionIds: number[];
            variants: components["schemas"]["ProductVariantView"][];
            images: components["schemas"]["ProductImageView"][];
            missingForPublish: string[];
            rowVersion: string;
        };
        PublicAnnouncement: {
            text: string;
            link: null | string;
        };
        PublicCategory: {
            /** Format: int32 */
            id: number;
            slug: string;
            name: string;
            imageUrl: null | string;
            /** Format: int32 */
            total: number;
            children: components["schemas"]["PublicCategory"][];
        };
        PublicGovernorate: {
            /** Format: int32 */
            id: number;
            name: string;
            /** Format: double */
            shippingFee: number;
            /** Format: int32 */
            deliveryDaysMin: number;
            /** Format: int32 */
            deliveryDaysMax: number;
        };
        PublicHomeSection: {
            type: components["schemas"]["HomeSectionType"];
            title: null | string;
            subtitle: null | string;
            imageUrl: null | string;
            buttonText: null | string;
            buttonLink: null | string;
            /** Format: int32 */
            itemCount: null | number;
        };
        PublicPage: {
            key: string;
            title: string;
            bodyHtml: string;
            heroImageUrl: null | string;
            seoTitle: null | string;
            seoDescription: null | string;
            /** Format: date-time */
            publishedAt: string;
        };
        PublicPhone: {
            label: string;
            number: string;
            isWhatsApp: boolean;
        };
        PublicReview: {
            /** Format: int32 */
            id: number;
            /** Format: int32 */
            rating: number;
            comment: string;
            name: string;
            isVerified: boolean;
            /** Format: date-time */
            sentAt: string;
            product: components["schemas"]["PublicReviewProduct"];
        };
        PublicReviewProduct: {
            slug: string;
            name: string;
        };
        PublicReviews: {
            items: components["schemas"]["PublicReview"][];
            /** Format: int32 */
            page: number;
            /** Format: int32 */
            pageSize: number;
            /** Format: int32 */
            total: number;
            rating: components["schemas"]["RatingFigures"];
        };
        PublicSettings: {
            brandName: string;
            whatsApp: null | string;
            phones: components["schemas"]["PublicPhone"][];
            address: null | string;
            mapUrl: null | string;
            workingHours: null | string;
            socialLinks: components["schemas"]["PublicSocialLink"][];
            publishedPages: string[];
            announcement: null | components["schemas"]["PublicAnnouncement"];
            /** Format: double */
            freeShippingThreshold: null | number;
            /** Format: int32 */
            lowStockThreshold: number;
            seoDefaults: components["schemas"]["SeoDefaults"];
        };
        PublicSocialLink: {
            platform: components["schemas"]["SocialPlatform"];
            url: string;
        };
        PublishPageRequest: {
            version: string;
        };
        RatingFigures: {
            /** Format: double */
            average: number;
            /** Format: int32 */
            count: number;
        };
        ReadReview: {
            /** Format: int32 */
            id: number;
            version: string;
        };
        RegenerateRecoveryCodes: {
            code: string;
        };
        Register: {
            registrationToken: string;
            fullName: string;
            /** Format: date */
            dateOfBirth: string;
            gender: components["schemas"]["Gender"];
            locale: components["schemas"]["Language"];
            agreedToTerms: boolean;
            email?: null | string;
        };
        ReorderImagesBody: {
            rowVersion: null | string;
            ids: null | number[];
        };
        /** @enum {unknown} */
        ReportKind: "Sales" | "Categories" | "Products" | "Governorates" | "Coupons" | "Cancellations";
        ResetAdminPasswordRequest: {
            temporaryPassword: string;
        };
        ReturnedLine: {
            /** Format: int32 */
            itemId: number;
            restock: boolean;
        };
        ReturnOrderLinesBody: {
            lines: components["schemas"]["ReturnedLine"][];
            version: string;
            note?: null | string;
        };
        ReviewCounts: {
            /** Format: int32 */
            pending: number;
            /** Format: int32 */
            approved: number;
            /** Format: int32 */
            declined: number;
        };
        ReviewedProduct: {
            /** Format: int32 */
            id: number;
            nameAr: null | string;
            nameEn: null | string;
            cover: null | components["schemas"]["ProductImageView"];
            isVisible: boolean;
            isDeleted: boolean;
        };
        /** @enum {unknown} */
        ReviewStatus: "Pending" | "Approved" | "Declined";
        ReviewStatusResult: {
            updated: number[];
            skipped: components["schemas"]["SkippedReview"][];
        };
        SalesChart: {
            unit: components["schemas"]["DayGroup"];
            points: components["schemas"]["SalesPoint"][];
        };
        SalesPoint: {
            /** Format: date */
            from: string;
            /** Format: date */
            to: string;
            /** Format: double */
            delivered: number;
            /** Format: double */
            expected: number;
        };
        SalesReport: {
            range: components["schemas"]["DateRange"];
            rows: components["schemas"]["SalesRow"][];
            total: components["schemas"]["SalesTotal"];
        };
        SalesRow: {
            /** Format: date */
            from: string;
            /** Format: date */
            to: string;
            /** Format: int32 */
            placed: number;
            /** Format: int32 */
            delivered: number;
            /** Format: double */
            revenue: number;
            /** Format: double */
            discount: number;
            /** Format: double */
            deliveryFees: number;
            /** Format: double */
            collected: number;
        };
        SalesTotal: {
            /** Format: int32 */
            placed: number;
            /** Format: int32 */
            delivered: number;
            /** Format: double */
            revenue: number;
            /** Format: double */
            discount: number;
            /** Format: double */
            deliveryFees: number;
            /** Format: double */
            collected: number;
        };
        SaveMessageNoteBody: {
            version: string;
            note?: null | string;
        };
        SavePageDraftRequest: {
            titleAr: null | string;
            titleEn: null | string;
            bodyHtmlAr: null | string;
            bodyHtmlEn: null | string;
            bodyJsonAr: null | string;
            bodyJsonEn: null | string;
            heroImageUrl: null | string;
            seoTitleAr: null | string;
            seoTitleEn: null | string;
            seoDescriptionAr: null | string;
            seoDescriptionEn: null | string;
            version: string;
        };
        SaveReviewNoteBody: {
            version: string;
            note?: null | string;
        };
        SaveVariantsBody: {
            rowVersion: null | string;
            colorIds: null | number[];
            sizeIds: null | number[];
            rows: null | components["schemas"]["VariantRowInput"][];
        };
        SearchedText: {
            query: string;
            /** Format: int32 */
            count: number;
            /** Format: double */
            averageResults: number;
        };
        SearchInsights: {
            /** Format: int32 */
            total: number;
            top: components["schemas"]["SearchedText"][];
            zeroResults: components["schemas"]["TextWithoutResults"][];
        };
        SearchMessages: {
            status?: null | components["schemas"]["ContactMessageStatus"];
            type?: null | components["schemas"]["ContactMessageType"];
            q?: null | string;
            /**
             * Format: int32
             * @default 1
             */
            page: number;
            /**
             * Format: int32
             * @default 24
             */
            pageSize: number;
            /** Format: int32 */
            customerId?: null | number;
        };
        SearchOrders: {
            status?: null | components["schemas"]["OrderStatus"];
            late?: null | boolean;
            /** Format: date */
            from?: null | string;
            /** Format: date */
            to?: null | string;
            /** Format: int32 */
            governorateId?: null | number;
            q?: null | string;
            /**
             * Format: int32
             * @default 1
             */
            page: number;
            /**
             * Format: int32
             * @default 24
             */
            pageSize: number;
            /** Format: int32 */
            customerId?: null | number;
        };
        SearchSuggestions: {
            products: components["schemas"]["SuggestedProduct"][];
            categories: components["schemas"]["SuggestedCategory"][];
            popular: string[];
            didYouMean: null | string;
        };
        SecuritySettingsView: {
            requireTwoFactorForAdmins: boolean;
        };
        SeenLine: {
            /** Format: int32 */
            variantId: number;
            /** Format: int32 */
            quantity: number;
            /** Format: double */
            unitPrice: number;
        };
        SeenQuote: {
            lines: components["schemas"]["SeenLine"][];
            /** Format: double */
            discount: number;
            /** Format: double */
            shippingFee: number;
            /** Format: double */
            total: number;
            couponCode?: null | string;
        };
        SendCode: {
            phone: string;
            locale: components["schemas"]["Language"];
        };
        SendContactMessageBody: {
            /** Format: uuid */
            sendKey: string;
            name: string;
            phone: string;
            type: components["schemas"]["ContactMessageType"];
            message: string;
            orderNumber?: null | string;
            token?: null | string;
            subject?: null | string;
        };
        SendPhoneCode: {
            newPhone: string;
        };
        SendReviewBody: {
            /** Format: int32 */
            rating: number;
            comment?: null | string;
        };
        SentReview: {
            review: components["schemas"]["MyReviewView"];
            rating: components["schemas"]["RatingFigures"];
        };
        SeoDefaults: {
            title: null | string;
            description: null | string;
            imageUrl: null | string;
        };
        SeoSettings: {
            titleAr: null | string;
            titleEn: null | string;
            descriptionAr: null | string;
            descriptionEn: null | string;
            defaultImageUrl: null | string;
            /** Format: int32 */
            version: number;
            /** Format: date-time */
            savedAt: null | string;
            savedBy: null | string;
        };
        SetAdminActiveRequest: {
            isActive: boolean;
        };
        SetCouponActiveBody: {
            isActive: boolean;
            version: string;
        };
        SetMessageStatusBody: {
            status: components["schemas"]["ContactMessageStatus"];
            version: string;
        };
        SetReviewStatus: {
            reviews: components["schemas"]["ReadReview"][];
            status: components["schemas"]["ReviewStatus"];
        };
        ShippingSettings: {
            /** Format: double */
            freeShippingThreshold: null | number;
            /** Format: int32 */
            lowStockThreshold: number;
            /** Format: double */
            maxOrderTotal: null | number;
            /** Format: int32 */
            maxOpenOrders: number;
            governorates: components["schemas"]["GovernorateView"][];
            /** Format: int32 */
            version: number;
            /** Format: date-time */
            savedAt: null | string;
            savedBy: null | string;
            returnSummaryAr: null | string;
            returnSummaryEn: null | string;
        };
        ShopperLine: {
            /** Format: int32 */
            variantId: number;
            /** Format: int32 */
            quantity: number;
        };
        ShopperState: {
            favorites: number[];
            cart: components["schemas"]["ShopperLine"][];
            isCustomer: boolean;
        };
        SignInResponse: {
            step: components["schemas"]["SignInStep"];
            challengeToken: null | string;
            accessToken: null | string;
            /** Format: int32 */
            expiresIn: null | number;
            admin: null | components["schemas"]["AdminProfile"];
        };
        /** @enum {unknown} */
        SignInStep: "SignedIn" | "TwoFactorCode" | "NewPassword" | "TwoFactorSetup";
        Sitemap: {
            categories: components["schemas"]["SitemapItem"][];
            pages: components["schemas"]["SitemapPage"][];
            /** Format: int32 */
            productPages: number;
        };
        SitemapItem: {
            slug: string;
            /** Format: date-time */
            updatedAt: string;
        };
        SitemapPage: {
            key: string;
            /** Format: date-time */
            updatedAt: string;
        };
        /** @enum {unknown} */
        SizeGroup: "Clothing" | "Shoes" | "Bags" | "OneSize";
        SizeGuideBody: {
            /** Format: int32 */
            categoryId: null | number;
            /** Format: int32 */
            productTypeId: null | number;
            titleAr: null | string;
            titleEn: null | string;
            columns: null | components["schemas"]["SizeGuideHeader"][];
            rows: null | string[][];
            notesAr?: null | string;
            notesEn?: null | string;
        };
        SizeGuideHeader: {
            headerAr: null | string;
            headerEn: null | string;
        };
        SizeGuideView: {
            /** Format: int32 */
            id: number;
            /** Format: int32 */
            categoryId: null | number;
            /** Format: int32 */
            productTypeId: null | number;
            titleAr: string;
            titleEn: string;
            columns: components["schemas"]["SizeGuideHeader"][];
            rows: string[][];
            notesAr: null | string;
            notesEn: null | string;
        };
        SkippedReview: {
            /** Format: int32 */
            id: number;
            code: string;
        };
        SocialLinkInput: {
            /** Format: int32 */
            id: null | number;
            platform: components["schemas"]["SocialPlatform"];
            url: string;
            isActive: boolean;
        };
        SocialLinkView: {
            /** Format: int32 */
            id: number;
            platform: components["schemas"]["SocialPlatform"];
            url: string;
            isActive: boolean;
            /** Format: int32 */
            displayOrder: number;
        };
        /** @enum {unknown} */
        SocialPlatform: "Facebook" | "Instagram" | "TikTok" | "X" | "YouTube" | "Snapchat" | "Pinterest" | "Threads" | "Other";
        SoldPieces: {
            /** Format: int32 */
            pieces: number;
            /** Format: double */
            revenue: number;
        };
        StockAdjustBody: {
            /** Format: int32 */
            change: number;
            reason: components["schemas"]["StockReason"];
            note: null | string;
        };
        StockAdjusted: {
            /** Format: int32 */
            variantId: number;
            /** Format: int32 */
            productId: number;
            /** Format: int32 */
            stockQuantity: number;
            movement: components["schemas"]["StockMovementView"];
        };
        StockMovementView: {
            /** Format: int64 */
            id: number;
            /** Format: int32 */
            change: number;
            /** Format: int32 */
            quantityAfter: number;
            reason: components["schemas"]["StockReason"];
            note: null | string;
            /** Format: int32 */
            orderId: null | number;
            /** Format: int32 */
            adminUserId: null | number;
            adminName: null | string;
            /** Format: date-time */
            createdAt: string;
        };
        /** @enum {unknown} */
        StockReason: "Restock" | "Damage" | "Correction" | "Return" | "Order" | "OrderCancel";
        SuggestedCategory: {
            slug: string;
            name: string;
        };
        SuggestedProduct: {
            /** Format: int32 */
            id: number;
            slug: string;
            name: string;
            image: null | components["schemas"]["CardImage"];
            /** Format: double */
            price: number;
            /** Format: double */
            compareAtPrice: null | number;
        };
        SynonymGroupBody: {
            words: string[];
        };
        SynonymGroupView: {
            /** Format: int32 */
            id: number;
            words: string[];
        };
        TextWithoutResults: {
            query: string;
            /** Format: int32 */
            count: number;
        };
        TopCoupon: {
            /** Format: int32 */
            id: number;
            code: string;
            isBatch: boolean;
            /** Format: int32 */
            orders: number;
            /** Format: double */
            discountTotal: number;
            /** Format: double */
            revenue: number;
        };
        TopProduct: {
            /** Format: int32 */
            id: number;
            nameAr: null | string;
            nameEn: null | string;
            cover: null | components["schemas"]["ProductImageView"];
            isDeleted: boolean;
            /** Format: int32 */
            pieces: number;
            /** Format: double */
            revenue: number;
        };
        TwoFactorKey: {
            key: string;
            otpAuthUri: string;
            qrImage: string;
        };
        TwoFactorTurnedOnResponse: {
            recoveryCodes: string[];
            signIn: null | components["schemas"]["SignInResponse"];
        };
        UpdateAdminRequest: {
            fullName: string;
            role: components["schemas"]["AdminRole"];
        };
        UpdateAnnouncement: {
            textAr: null | string;
            textEn: null | string;
            link: null | string;
            isActive: boolean;
            /** Format: date-time */
            startsAt: null | string;
            /** Format: date-time */
            endsAt: null | string;
            /** Format: int32 */
            version: number;
        };
        UpdateCartLineBody: {
            /** Format: int32 */
            quantity: number;
            /** Format: double */
            unitPrice?: null | number;
        };
        UpdateContact: {
            brandEmail: null | string;
            addressAr: null | string;
            addressEn: null | string;
            mapUrl: null | string;
            workingHoursAr: null | string;
            workingHoursEn: null | string;
            phones: components["schemas"]["PhoneInput"][];
            socialLinks: components["schemas"]["SocialLinkInput"][];
            /** Format: int32 */
            version: number;
        };
        UpdateCoupon: {
            code?: null | string;
            version: string;
            name: null | string;
            titleAr?: null | string;
            titleEn?: null | string;
            descriptionAr?: null | string;
            descriptionEn?: null | string;
            type: components["schemas"]["CouponType"];
            /** Format: double */
            value?: null | number;
            /** Format: double */
            maxDiscount?: null | number;
            /** Format: double */
            minSubtotal?: null | number;
            /** Format: int32 */
            minItems?: null | number;
            /** Format: date-time */
            startsAt: string;
            /** Format: date-time */
            endsAt?: null | string;
            /** Format: int32 */
            usageLimit?: null | number;
            /** Format: int32 */
            perCustomerLimit?: null | number;
            firstOrderOnly?: boolean;
            excludeSaleItems?: boolean;
            scope: components["schemas"]["CouponScope"];
            categoryIds?: null | number[];
            productIds?: null | number[];
            excludedProductIds?: null | number[];
            onlyChosenCustomers?: boolean;
            customerIds?: null | number[];
            isActive?: boolean;
        };
        UpdateHomeSections: {
            sections: components["schemas"]["HomeSectionInput"][];
        };
        UpdateMe: {
            fullName: string;
            preferredLocale?: null | string;
            preferredTheme?: null | string;
        };
        UpdateOrderNoteBody: {
            version: string;
            note?: null | string;
        };
        UpdateProfile: {
            fullName: string;
            /** Format: date */
            dateOfBirth: string;
            gender: components["schemas"]["Gender"];
            preferredLocale: components["schemas"]["Language"];
            email?: null | string;
        };
        UpdateSecuritySettings: {
            requireTwoFactorForAdmins: boolean;
        };
        UpdateSeo: {
            titleAr: null | string;
            titleEn: null | string;
            descriptionAr: null | string;
            descriptionEn: null | string;
            defaultImageUrl: null | string;
            /** Format: int32 */
            version: number;
        };
        UpdateShipping: {
            /** Format: double */
            freeShippingThreshold: null | number;
            /** Format: int32 */
            lowStockThreshold: number;
            /** Format: double */
            maxOrderTotal: null | number;
            /** Format: int32 */
            maxOpenOrders: number;
            governorates: components["schemas"]["GovernorateInput"][];
            /** Format: int32 */
            version: number;
            returnSummaryAr?: null | string;
            returnSummaryEn?: null | string;
        };
        UploadedImage: {
            url: string;
            /** Format: int32 */
            width: number;
            /** Format: int32 */
            height: number;
        };
        VariantAvailabilityView: {
            options: components["schemas"]["VariantOptions"];
            variants: components["schemas"]["VariantChoice"][];
        };
        VariantChoice: {
            /** Format: int32 */
            id: number;
            /** Format: int32 */
            colorId: null | number;
            /** Format: int32 */
            sizeId: null | number;
            inStock: boolean;
            /** Format: int32 */
            lowStockCount?: null | number;
        };
        VariantOptions: {
            colors: components["schemas"]["AvailableColor"][];
            sizes: components["schemas"]["AvailableSize"][];
        };
        VariantRowInput: {
            /** Format: int32 */
            colorId: null | number;
            /** Format: int32 */
            sizeId: null | number;
            sku: null | string;
            /** Format: int32 */
            stockQuantity: number;
            isActive: boolean;
        };
        /** @enum {unknown} */
        VariantStockStatus: "inStock" | "low" | "out";
        VerifyCode: {
            challengeId: string;
            code: string;
        };
        VerifyTwoFactor: {
            challengeToken: string;
            code?: null | string;
            recoveryCode?: null | string;
        };
        /** @enum {unknown} */
        Website: "Storefront" | "Dashboard";
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    health: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Health"];
                };
            };
            /** @description Service Unavailable */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Health"];
                };
            };
        };
    };
    ping: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Ping"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getPublicSettings: {
        parameters: {
            query?: {
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PublicSettings"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listPublicGovernorates: {
        parameters: {
            query?: {
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PublicGovernorate"][];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listPublicHomeSections: {
        parameters: {
            query?: {
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PublicHomeSection"][];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getPublicPage: {
        parameters: {
            query?: {
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path: {
                /** @description about, returns, delivery, privacy or terms */
                key: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PublicPage"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getCart: {
        parameters: {
            query?: {
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CartView"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    addToCart: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AddToCart"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AddedToCart"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Too Many Requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    removeCartLine: {
        parameters: {
            query?: {
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path: {
                variantId: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CartView"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    updateCartLine: {
        parameters: {
            query?: {
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path: {
                variantId: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateCartLineBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CartView"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    applyCoupon: {
        parameters: {
            query?: {
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ApplyCouponBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CartView"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Too Many Requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    removeCoupon: {
        parameters: {
            query?: {
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CartView"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    markCartSeen: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MarkCartSeen"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listPublicCategories: {
        parameters: {
            query?: {
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PublicCategory"][];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getPublicCategory: {
        parameters: {
            query?: {
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path: {
                slug: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CategoryPageAnswer"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listPublicProducts: {
        parameters: {
            query?: {
                /** @description A category slug. Lists it and its children. Not together with collection. */
                category?: string;
                /** @description new or best-sellers. Not together with category. */
                collection?: string;
                /** @description The exact slug of a tag. An unknown or inactive one lists nothing. */
                tag?: string;
                /** @description What she typed. Fewer than 2 letters or digits counts as no text. */
                q?: string;
                /** @description Category slugs, each with its children. Like every list here: at most 20, any of them may match. */
                categories?: string[];
                /** @description Product type slugs. */
                types?: string[];
                /** @description Age group slugs. */
                ages?: string[];
                /** @description Colour slugs. With sizes, one choice in stock must have both. */
                colors?: string[];
                /** @description Size codes. */
                sizes?: string[];
                /** @description Material slugs. */
                materials?: string[];
                /** @description Occasion slugs. */
                occasions?: string[];
                /** @description Season slugs. */
                seasons?: string[];
                /** @description Fit slugs. */
                fits?: string[];
                /** @description In pounds, this price included. */
                minPrice?: number;
                /** @description In pounds, this price included. */
                maxPrice?: number;
                /** @description From 1 to 5. Only products with 3 or more ratings count. */
                minRating?: number;
                /** @description Only products with a choice in stock. */
                inStock?: boolean;
                /** @description Only products with an old price. */
                onSale?: boolean;
                /** @description Only products still marked New. */
                isNew?: boolean;
                /** @description Only best sellers. */
                bestSeller?: boolean;
                /** @description recommended (default), newest, price_asc, price_desc, best_selling or top_rated. */
                sort?: string;
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
                page?: number;
                /** @description From 1 to 48 products. */
                pageSize?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductListing"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Too Many Requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getPublicProduct: {
        parameters: {
            query?: {
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path: {
                slug: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductDetailAnswer"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getVariantAvailability: {
        parameters: {
            query?: {
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["VariantAvailabilityView"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listBestSellers: {
        parameters: {
            query?: {
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
                page?: number;
                /** @description From 1 to 48 products. */
                pageSize?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagedListOfProductCardView"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listProductCards: {
        parameters: {
            query?: {
                /** @description 1 to 12 product ids, separated by commas, in the order to show. */
                ids?: string;
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductCardView"][];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listSimilarProducts: {
        parameters: {
            query?: {
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
                /** @description At least 1; more than 12 gives 12. */
                take?: number;
            };
            header?: never;
            path: {
                slug: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductCardView"][];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    sendContactMessage: {
        parameters: {
            query?: {
                /** @description ar or en, the page she writes on: she is answered in it. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SendContactMessageBody"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Payload Too Large */
            413: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Too Many Requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listFavorites: {
        parameters: {
            query?: {
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
                page?: number;
                /** @description From 1 to 48 products. */
                pageSize?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagedListOfProductCardView"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Service Unavailable */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    saveFavorite: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                productId: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Too Many Requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    removeFavorite: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                productId: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getHome: {
        parameters: {
            query?: {
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HomeView"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    joinNewsletter: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["JoinNewsletter"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Payload Too Large */
            413: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Too Many Requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    reportProblem: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ProblemBody"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Payload Too Large */
            413: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Too Many Requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listReviews: {
        parameters: {
            query?: {
                /** @description 1 to 5, exactly this many. Without it, all of them. */
                stars?: number;
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
                page?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PublicReviews"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getMyReview: {
        parameters: {
            query?: {
                /** @description ar or en, for a guest's name. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path: {
                productId: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MyReviewState"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    sendMyReview: {
        parameters: {
            query?: {
                /** @description ar or en, for a guest's name. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path: {
                productId: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SendReviewBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SentReview"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Payload Too Large */
            413: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Too Many Requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    deleteMyReview: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                productId: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    suggestSearch: {
        parameters: {
            query?: {
                /** @description What she typed. Fewer than 2 letters or digits counts as no text. */
                q?: string;
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SearchSuggestions"];
                };
            };
            /** @description Too Many Requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getProductFacets: {
        parameters: {
            query?: {
                /** @description A category slug. Lists it and its children. Not together with collection. */
                category?: string;
                /** @description new or best-sellers. Not together with category. */
                collection?: string;
                /** @description The exact slug of a tag. An unknown or inactive one lists nothing. */
                tag?: string;
                /** @description What she typed. Fewer than 2 letters or digits counts as no text. */
                q?: string;
                /** @description Category slugs, each with its children. Like every list here: at most 20, any of them may match. */
                categories?: string[];
                /** @description Product type slugs. */
                types?: string[];
                /** @description Age group slugs. */
                ages?: string[];
                /** @description Colour slugs. With sizes, one choice in stock must have both. */
                colors?: string[];
                /** @description Size codes. */
                sizes?: string[];
                /** @description Material slugs. */
                materials?: string[];
                /** @description Occasion slugs. */
                occasions?: string[];
                /** @description Season slugs. */
                seasons?: string[];
                /** @description Fit slugs. */
                fits?: string[];
                /** @description In pounds, this price included. */
                minPrice?: number;
                /** @description In pounds, this price included. */
                maxPrice?: number;
                /** @description From 1 to 5. Only products with 3 or more ratings count. */
                minRating?: number;
                /** @description Only products with a choice in stock. */
                inStock?: boolean;
                /** @description Only products with an old price. */
                onSale?: boolean;
                /** @description Only products still marked New. */
                isNew?: boolean;
                /** @description Only best sellers. */
                bestSeller?: boolean;
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductFacets"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Too Many Requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    logSearch: {
        parameters: {
            query?: {
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LogSearchBody"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Too Many Requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getShopper: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ShopperState"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    importShopperLists: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ImportLists"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ShopperState"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Payload Too Large */
            413: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Too Many Requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listAddresses: {
        parameters: {
            query?: {
                /** @description ar or en, for the governorate's name. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AddressView"][];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    createAddress: {
        parameters: {
            query?: {
                /** @description ar or en, for the governorate's name. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AddressInput"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AddressView"][];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    updateAddress: {
        parameters: {
            query?: {
                /** @description ar or en, for the governorate's name. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AddressInput"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AddressView"][];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    deleteAddress: {
        parameters: {
            query?: {
                /** @description ar or en, for the governorate's name. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AddressView"][];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    setDefaultAddress: {
        parameters: {
            query?: {
                /** @description ar or en, for the governorate's name. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AddressView"][];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getAlerts: {
        parameters: {
            query: {
                /** @description The product whose page she sees. */
                productId: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AlertsView"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    askAlert: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AskAlert"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    askAlertCode: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AskCode"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CodeSent"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Too Many Requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Bad Gateway */
            502: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Service Unavailable */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    confirmAlert: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ConfirmAlert"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Gone */
            410: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Too Many Requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    cancelAlert: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                variantId: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getCheckout: {
        parameters: {
            query?: {
                /** @description Where the order goes. Without it there is no shipping and no total. */
                governorateId?: number;
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CheckoutView"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    placeOrder: {
        parameters: {
            query?: {
                /** @description ar or en: the language of messages about the order. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PlaceOrderBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlacedOrder"];
                };
            };
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlacedOrder"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Too Many Requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    sendCustomerCode: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SendCode"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CodeSent"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Too Many Requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Bad Gateway */
            502: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Service Unavailable */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    verifyCustomerCode: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["VerifyCode"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AuthReply"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Gone */
            410: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Too Many Requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    registerCustomer: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Register"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AuthReply"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Gone */
            410: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Too Many Requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    refreshCustomer: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    logoutCustomer: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listMyOrders: {
        parameters: {
            query?: {
                page?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagedListOfMyOrderListItem"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getMyOrder: {
        parameters: {
            query?: {
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path: {
                /** @description Such as DK-261224-0042. */
                number: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MyOrderView"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    cancelMyOrder: {
        parameters: {
            query?: {
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
            };
            header?: never;
            path: {
                /** @description Such as DK-261224-0042. */
                number: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CancelMyOrderBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MyOrderView"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getProfile: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CustomerProfile"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    updateProfile: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateProfile"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CustomerProfile"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    sendPhoneCode: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SendPhoneCode"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CodeSent"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Too Many Requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Bad Gateway */
            502: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Service Unavailable */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    confirmPhone: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ConfirmPhone"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CustomerProfile"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Gone */
            410: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Too Many Requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    sendDeletionCode: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CodeSent"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Too Many Requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Bad Gateway */
            502: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Service Unavailable */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    deleteAccount: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DeleteAccount"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Gone */
            410: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Too Many Requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listMyReviews: {
        parameters: {
            query?: {
                /** @description ar or en. Without it, Accept-Language decides. */
                lang?: string;
                page?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagedListOfMyReviewListItem"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getSitemap: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Sitemap"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getSitemapProducts: {
        parameters: {
            query?: {
                page?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SitemapItem"][];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    adminLogin: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Login"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SignInResponse"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    adminVerifyTwoFactor: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["VerifyTwoFactor"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SignInResponse"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    adminChangeFirstPassword: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ChangeFirstPassword"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SignInResponse"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    adminRefresh: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AccessTokenResponse"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    adminLogout: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    adminLogoutAll: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    adminSessions: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminSessionView"][];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    adminEndSession: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    adminMe: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminProfile"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    adminUpdateMe: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateMe"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminProfile"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    adminChangePassword: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ChangePassword"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    adminBeginTwoFactorSetup: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["BeginTwoFactorSetup"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["TwoFactorKey"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    adminConfirmTwoFactorSetup: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ConfirmTwoFactorSetup"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["TwoFactorTurnedOnResponse"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    adminDisableTwoFactor: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DisableTwoFactor"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    adminRegenerateRecoveryCodes: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RegenerateRecoveryCodes"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NewRecoveryCodes"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listAdmins: {
        parameters: {
            query?: {
                page?: number;
                pageSize?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagedListOfAdminDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    createAdmin: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateAdmin"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getAdmin: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    updateAdmin: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateAdminRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    setAdminActive: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SetAdminActiveRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    resetAdminPassword: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ResetAdminPasswordRequest"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    resetAdminTwoFactor: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listAuditLog: {
        parameters: {
            query?: {
                adminId?: number;
                category?: components["schemas"]["AuditCategory"];
                entityType?: string;
                from?: string;
                to?: string;
                page?: number;
                pageSize?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagedListOfAuditEntry"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listCategoryTree: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CategoryNode"][];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    createCategory: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CategoryBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CategoryView"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    reorderCategories: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CategoryOrderItem"][];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CategoryNode"][];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getCategory: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CategoryView"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    updateCategory: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CategoryBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CategoryView"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    deleteCategory: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listPages: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PageSummary"][];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getPage: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                key: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PageDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    savePageDraft: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                key: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SavePageDraftRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PageDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    publishPage: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                key: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PublishPageRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PageDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listCoupons: {
        parameters: {
            query?: {
                q?: string;
                status?: components["schemas"]["CouponStatus"];
                type?: components["schemas"]["CouponType"];
                sort?: components["schemas"]["CouponSort"];
                page?: number;
                pageSize?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagedListOfCouponRow"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    createCoupon: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateCoupon"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CouponView"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    newCouponCode: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FreeCouponCode"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getCoupon: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CouponView"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    updateCoupon: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateCoupon"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CouponView"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    deleteCoupon: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DeletedCoupon"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    setCouponActive: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SetCouponActiveBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CouponView"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getCouponReport: {
        parameters: {
            query?: {
                from?: string;
                to?: string;
            };
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CouponReport"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listCouponUses: {
        parameters: {
            query?: {
                page?: number;
                pageSize?: number;
            };
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagedListOfCouponUseRow"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    exportCouponUses: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "text/csv": string;
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listCouponCodes: {
        parameters: {
            query?: {
                page?: number;
                pageSize?: number;
            };
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagedListOfCouponCodeRow"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    exportCouponCodes: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "text/csv": string;
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    findCustomers: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FindCustomers"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FoundCustomer"][];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listCustomers: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ListCustomers"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagedListOfAdminCustomerRow"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getCustomer: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminCustomerView"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getCustomerDetails: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminCustomerDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listCustomerCoupons: {
        parameters: {
            query?: {
                page?: number;
                pageSize?: number;
            };
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagedListOfCustomerCouponUse"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    blockCustomer: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["BlockCustomerBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminCustomerDetails"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    unblockCustomer: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminCustomerDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    exportCustomers: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ExportCustomers"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "text/csv": string;
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getHomeSections: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HomeSectionsSettings"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    updateHomeSections: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateHomeSections"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HomeSectionsSettings"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listLookups: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                kind: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LookupView"][];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    createLookup: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                kind: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LookupBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LookupView"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    reorderLookups: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                kind: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LookupOrderBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LookupView"][];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    updateLookup: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                kind: string;
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LookupBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LookupView"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    deleteLookup: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                kind: string;
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    searchMessages: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SearchMessages"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagedListOfAdminMessageRow"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    countMessages: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MessageCounts"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getMessage: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminMessageView"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    markMessageRead: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminMessageView"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    takeMessage: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminMessageView"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    setMessageStatus: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SetMessageStatusBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminMessageView"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    saveMessageNote: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SaveMessageNoteBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminMessageView"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getOrderPrint: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OrderPrintView"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    exportOrders: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ExportOrders"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "text/csv": string;
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listOrderGovernorates: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OrderGovernorate"][];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getCategoryProductOrder: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OrderedProduct"][];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    reorderCategoryProducts: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ProductOrderBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OrderedProduct"][];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getBestSellerOrder: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OrderedProduct"][];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    reorderBestSellers: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ProductOrderBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OrderedProduct"][];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    setBestSeller: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["BestSellerBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OrderedProduct"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    searchOrders: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SearchOrders"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagedListOfAdminOrderRow"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    countOrders: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OrderCounts"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getOrder: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminOrderView"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    quoteDelivery: {
        parameters: {
            query: {
                governorateId: number;
            };
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DeliveryQuote"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    changeOrderStatus: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ChangeOrderStatusBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminOrderView"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    returnOrderLines: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReturnOrderLinesBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminOrderView"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    correctDelivery: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CorrectDeliveryBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminOrderView"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    updateOrderNote: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateOrderNoteBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminOrderView"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    resendOrderNotification: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                type: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminOrderView"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getOverviewOrders: {
        parameters: {
            query?: {
                period?: components["schemas"]["PeriodChoice"];
                /** @description A day in Cairo, only with the period Custom. */
                from?: string;
                /** @description A day in Cairo, included and not after today, only with the period Custom. */
                to?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OverviewOrders"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getOverviewSales: {
        parameters: {
            query?: {
                period?: components["schemas"]["PeriodChoice"];
                /** @description A day in Cairo, only with the period Custom. */
                from?: string;
                /** @description A day in Cairo, included and not after today, only with the period Custom. */
                to?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OverviewSales"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getOverviewTop: {
        parameters: {
            query?: {
                period?: components["schemas"]["PeriodChoice"];
                /** @description A day in Cairo, only with the period Custom. */
                from?: string;
                /** @description A day in Cairo, included and not after today, only with the period Custom. */
                to?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OverviewTop"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listProducts: {
        parameters: {
            query?: {
                q?: string;
                categoryId?: number;
                status?: components["schemas"]["ProductStatus"];
                isBestSeller?: boolean;
                stock?: components["schemas"]["ProductStockFilter"];
                sort?: components["schemas"]["ProductSort"];
                page?: number;
                pageSize?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagedListOfProductListItem"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    createProduct: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ProductBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductView"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    searchAdminProducts: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ProductSearchBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagedListOfProductListItem"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    duplicateProduct: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductView"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    bulkUpdateProducts: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["BulkProductsBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BulkProductsResult"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getProduct: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductView"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    updateProduct: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ProductBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductView"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    deleteProduct: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    publishProduct: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductView"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    archiveProduct: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductView"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    saveProductVariants: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SaveVariantsBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductView"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    uploadProductImages: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": {
                    files: components["schemas"]["IFormFileCollection"];
                };
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductView"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    reorderProductImages: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReorderImagesBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductView"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    deleteProductImage: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                imageId: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductView"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    describeProductImage: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
                imageId: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DescribeImageBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductView"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getSalesReport: {
        parameters: {
            query?: {
                period?: components["schemas"]["PeriodChoice"];
                /** @description A day in Cairo, only with the period Custom. */
                from?: string;
                /** @description A day in Cairo, included and not after today, only with the period Custom. */
                to?: string;
                /** @description What a row is. Weeks begin on Saturday. */
                groupBy?: components["schemas"]["DayGroup"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SalesReport"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getCategoryReport: {
        parameters: {
            query?: {
                period?: components["schemas"]["PeriodChoice"];
                /** @description A day in Cairo, only with the period Custom. */
                from?: string;
                /** @description A day in Cairo, included and not after today, only with the period Custom. */
                to?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CategoryReport"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getProductReport: {
        parameters: {
            query?: {
                period?: components["schemas"]["PeriodChoice"];
                /** @description A day in Cairo, only with the period Custom. */
                from?: string;
                /** @description A day in Cairo, included and not after today, only with the period Custom. */
                to?: string;
                page?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductReport"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getGovernorateReport: {
        parameters: {
            query?: {
                period?: components["schemas"]["PeriodChoice"];
                /** @description A day in Cairo, only with the period Custom. */
                from?: string;
                /** @description A day in Cairo, included and not after today, only with the period Custom. */
                to?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GovernorateReport"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getCouponSalesReport: {
        parameters: {
            query?: {
                period?: components["schemas"]["PeriodChoice"];
                /** @description A day in Cairo, only with the period Custom. */
                from?: string;
                /** @description A day in Cairo, included and not after today, only with the period Custom. */
                to?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CouponSalesReport"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getCancellationReport: {
        parameters: {
            query?: {
                period?: components["schemas"]["PeriodChoice"];
                /** @description A day in Cairo, only with the period Custom. */
                from?: string;
                /** @description A day in Cairo, included and not after today, only with the period Custom. */
                to?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CancellationReport"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    exportReport: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ExportReport"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "text/csv": string;
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listReviewsForAdmins: {
        parameters: {
            query?: {
                status?: components["schemas"]["ReviewStatus"];
                stars?: number;
                productId?: number;
                customerId?: number;
                withComment?: boolean;
                page?: number;
                pageSize?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagedListOfAdminReviewView"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    countReviews: {
        parameters: {
            query?: {
                withComment?: boolean;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ReviewCounts"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getReviewForAdmins: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminReviewView"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    setReviewStatus: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SetReviewStatus"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ReviewStatusResult"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    featureReview: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FeatureReviewBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminReviewView"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    saveReviewNote: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SaveReviewNoteBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminReviewView"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getSearchInsights: {
        parameters: {
            query?: {
                /** @description First day, in Cairo. */
                from?: string;
                /** @description Last day, in Cairo, included. */
                to?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SearchInsights"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listPopularSearches: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PopularSearchText"][];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    savePopularSearches: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PopularSearchesBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PopularSearchText"][];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listSynonymGroups: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SynonymGroupView"][];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    createSynonymGroup: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SynonymGroupBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SynonymGroupView"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    updateSynonymGroup: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SynonymGroupBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SynonymGroupView"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    deleteSynonymGroup: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["ProblemDetails"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getSecuritySettings: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SecuritySettingsView"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    updateSecuritySettings: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateSecuritySettings"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SecuritySettingsView"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getSettings: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminSettings"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    updateContactSettings: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateContact"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminSettings"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    updateShippingSettings: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateShipping"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminSettings"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    updateAnnouncementSettings: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateAnnouncement"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminSettings"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    updateSeoSettings: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateSeo"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminSettings"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listPhones: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PhoneView"][];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listSocialLinks: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SocialLinkView"][];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listGovernorates: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GovernorateView"][];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listSizeGuides: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SizeGuideView"][];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    createSizeGuide: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SizeGuideBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SizeGuideView"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    findSizeGuide: {
        parameters: {
            query?: {
                categoryId?: number;
                productTypeId?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SizeGuideView"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getSizeGuide: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SizeGuideView"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    updateSizeGuide: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SizeGuideBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SizeGuideView"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    deleteSizeGuide: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    adjustStock: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["StockAdjustBody"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["StockAdjusted"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    getStockHistory: {
        parameters: {
            query?: {
                page?: number;
                pageSize?: number;
            };
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagedListOfStockMovementView"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    listLowStock: {
        parameters: {
            query?: {
                page?: number;
                pageSize?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PagedListOfLowStockItem"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
    uploadImage: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": {
                    file?: components["schemas"]["IFormFile"];
                };
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UploadedImage"];
                };
            };
            /** @description Error */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/problem+json": components["schemas"]["Problem"];
                };
            };
        };
    };
}
