import { Suspense } from "react";
import { Main } from "@/components/Page";
import { titled } from "@/lib/metadata";
import { SearchResults } from "./SearchResults";

export const generateMetadata = titled((t) => t.find.title);

export default function SearchPage() {
  return (
    <Main>
      <Suspense>
        <SearchResults />
      </Suspense>
    </Main>
  );
}
