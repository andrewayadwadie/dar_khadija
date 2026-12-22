import type { Locale } from "@dar-khadija/i18n";
import { ChipLink } from "@dar-khadija/ui";
import type { ProductDetailView } from "@/lib/api";

/** Each leads to every piece with exactly that tag (008 US3). */
export function ProductTags({
  tags,
  label,
  locale,
}: {
  tags: ProductDetailView["tags"];
  label: string;
  locale: Locale;
}) {
  if (!tags.length) return null;

  return (
    <ul aria-label={label} className="flex min-w-0 flex-wrap gap-2">
      {tags.map(({ slug, name }) => (
        <li key={slug} className="min-w-0">
          <ChipLink
            href={`/${locale}/search?${new URLSearchParams({ tag: slug })}`}
            prefetch={false}
            className="max-w-full"
          >
            <bdi className="truncate">{`#${name.replace(/\s+/g, "_")}`}</bdi>
          </ChipLink>
        </li>
      ))}
    </ul>
  );
}
