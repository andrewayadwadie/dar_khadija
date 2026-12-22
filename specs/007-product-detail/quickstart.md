# Product page SEO verification

Set `SITE_URL` to the storefront’s public origin before building and serving it. Product canonicals, language alternates and structured-data links use this origin. The canonical URL excludes colour and size query parameters.

To check the server HTML locally, start the apps and API using the [foundation quickstart](../001-foundation/quickstart.md) and run the product SEO Playwright test with the development Owner credentials in the environment.

```sh
pnpm -C frontend e2e storefront-product.spec.ts --project dashboard-api --grep 'server HTML'
```

For SC-003, open [Google’s Rich Results Test](https://search.google.com/test/rich-results) and test a published product URL. For a local product, sign in if prompted, select **Code**, and paste the rendered product markup with public-format HTTPS URLs in the structured data. Review the Product snippets, Merchant listings and Breadcrumbs results. Use a product with a primary image and check that a product with fewer than three ratings omits `aggregateRating`.

## Verification record

- The API-backed Playwright test found localized metadata and both structured-data items in the Arabic and English server responses. The test product had an image, low stock and no ratings.
- The [Schema.org Markup Validator](https://validator.schema.org/) found `Product` and `BreadcrumbList` in the rendered Arabic test page with zero errors and zero warnings.
- Google’s Rich Results Test validated Product snippets, Merchant listings and Breadcrumbs for the Arabic test product in Code mode. The sample used the rendered JSON-LD with its localhost origins replaced by HTTPS fixture origins. Product snippets and Merchant listings had non-critical notices. The code test verified markup eligibility. Public image access can be checked on the deployed product. [Google validation report](https://search.google.com/test/rich-results/result?id=rkC-ORYQWIsTxVBgFvHXMg)
