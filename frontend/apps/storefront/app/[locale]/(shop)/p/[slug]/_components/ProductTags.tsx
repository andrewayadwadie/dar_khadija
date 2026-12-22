import { Chip } from "@dar-khadija/ui";
import type { ProductDetailView } from "@/lib/api";

export function ProductTags({ tags, label }: { tags: ProductDetailView["tags"]; label: string }) {
  if (!tags.length) return null;

  return (
    <ul aria-label={label} className="flex min-w-0 flex-wrap gap-2">
      {tags.map(({ slug, name }) => (
        <li key={slug} className="min-w-0">
          <Chip readOnly className="max-w-full">
            <bdi className="truncate">{`#${name.replace(/\s+/g, "_")}`}</bdi>
          </Chip>
        </li>
      ))}
    </ul>
  );
}
