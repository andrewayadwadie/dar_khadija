import { SizeGuideTable } from "@dar-khadija/ui";
import type { ProductDetailView } from "@/lib/api";

export type ProductSizeGuide = NonNullable<ProductDetailView["sizeGuide"]>;

export function SizeGuideContent({ guide }: { guide: ProductSizeGuide }) {
  return (
    <div className="grid min-w-0 gap-3">
      <SizeGuideTable title={guide.title} {...guide.table} />
      {guide.notes && (
        <p className="text-body-sm wrap-anywhere whitespace-pre-line">{guide.notes}</p>
      )}
    </div>
  );
}
