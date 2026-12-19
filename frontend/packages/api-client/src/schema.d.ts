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
    "/api/v1/admin/home-sections": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** All seven home sections, in order, in both languages, and who saved them last */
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
        delete?: never;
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
        /** @enum {unknown} */
        AdminRole: "Owner" | "Manager" | "OrdersStaff";
        AdminSettings: {
            contact: components["schemas"]["ContactSettings"];
            phones: components["schemas"]["PhoneView"][];
            socialLinks: components["schemas"]["SocialLinkView"][];
            shipping: components["schemas"]["ShippingSettings"];
            announcement: components["schemas"]["AnnouncementSettings"];
            seo: components["schemas"]["SeoSettings"];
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
        BeginTwoFactorSetup: {
            challengeToken?: null | string;
        };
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
        ChangePassword: {
            currentPassword: string;
            newPassword: string;
        };
        ConfirmTwoFactorSetup: {
            code: string;
            challengeToken?: null | string;
        };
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
        CreateAdmin: {
            email: string;
            fullName: string;
            role: components["schemas"]["AdminRole"];
            temporaryPassword: string;
        };
        DisableTwoFactor: {
            code?: null | string;
            recoveryCode?: null | string;
        };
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
        HomeSectionType: "Hero" | "BestSellers" | "CategoryRows" | "NewIn" | "CustomerReviews" | "PromoBand" | "Newsletter";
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
        /** Format: binary */
        IFormFile: string;
        JsonElement: unknown;
        Login: {
            email: string;
            password: string;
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
        };
        NewRecoveryCodes: {
            recoveryCodes: string[];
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
        PagedListOfAdminDetails: {
            items: components["schemas"]["AdminDetails"][];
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
        };
        PublicAnnouncement: {
            text: string;
            link: null | string;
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
        RegenerateRecoveryCodes: {
            code: string;
        };
        ResetAdminPasswordRequest: {
            temporaryPassword: string;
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
        SecuritySettingsView: {
            requireTwoFactorForAdmins: boolean;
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
        ShippingSettings: {
            /** Format: double */
            freeShippingThreshold: null | number;
            /** Format: int32 */
            lowStockThreshold: number;
            governorates: components["schemas"]["GovernorateView"][];
            /** Format: int32 */
            version: number;
            /** Format: date-time */
            savedAt: null | string;
            savedBy: null | string;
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
        /** @enum {unknown} */
        SizeGroup: "Clothing" | "Shoes" | "Bags" | "OneSize" | null;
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
        UpdateHomeSections: {
            sections: components["schemas"]["HomeSectionInput"][];
        };
        UpdateMe: {
            fullName: string;
            preferredLocale?: null | string;
            preferredTheme?: null | string;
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
            governorates: components["schemas"]["GovernorateInput"][];
            /** Format: int32 */
            version: number;
        };
        UploadedImage: {
            url: string;
            /** Format: int32 */
            width: number;
            /** Format: int32 */
            height: number;
        };
        VerifyTwoFactor: {
            challengeToken: string;
            code?: null | string;
            recoveryCode?: null | string;
        };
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
