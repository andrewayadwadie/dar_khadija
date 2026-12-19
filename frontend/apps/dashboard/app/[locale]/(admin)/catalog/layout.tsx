import { WriteAccess } from "@/lib/write-access";

/** Every catalogue screen: OrdersStaff may look and change nothing; the API refuses their writes itself. */
export default function CatalogLayout({ children }: LayoutProps<"/[locale]/catalog">) {
  return (
    <WriteAccess permission="catalog.write" notice="dashboard.catalog.readOnly">
      {children}
    </WriteAccess>
  );
}
