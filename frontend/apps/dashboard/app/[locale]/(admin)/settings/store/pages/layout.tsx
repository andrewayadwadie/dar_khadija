import { PagesList } from "./PagesList";

/** The list stays while she goes from page to page. */
export default function PagesLayout({ children }: LayoutProps<"/[locale]/settings/store/pages">) {
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[18.75rem_minmax(0,1fr)]">
      <PagesList />
      {children}
    </div>
  );
}
