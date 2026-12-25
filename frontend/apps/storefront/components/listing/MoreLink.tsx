import { Button } from "@dar-khadija/ui";
import type { MouseEvent } from "react";

/**
 * Load more under a list, see `useLoadMore`. A real link to the next page. Give it the page as its `key`: the
 * old block then leaves as the cards arrive instead of being pushed down, which counts as a layout shift once
 * the page takes longer than half a second to load.
 */
export function MoreLink({
  link: { page, busy, failed, onClick },
  path,
  params,
  texts,
}: {
  link: {
    page: number;
    busy: boolean;
    failed: boolean;
    onClick: (event: MouseEvent) => Promise<void>;
  };
  /** The list's address without a query. */
  path: string;
  /** The rest of the address, kept in the link. */
  params?: Record<string, string>;
  texts: { more: string; loading: string; failed: string };
}) {
  return (
    <div className="grid justify-items-center gap-3">
      {failed && (
        <p role="alert" className="text-body-sm text-danger">
          {texts.failed}
        </p>
      )}
      <Button
        variant="outline"
        size="lg"
        href={`${path}?${new URLSearchParams({ ...params, page: String(page + 1) })}`}
        prefetch={false}
        loading={busy}
        onClick={onClick as never}
      >
        {texts.more}
      </Button>
      <p role="status" className="sr-only">
        {busy ? texts.loading : ""}
      </p>
    </div>
  );
}
