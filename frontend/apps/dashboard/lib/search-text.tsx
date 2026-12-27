"use client";

import { createContext, type ReactNode, use, useId, useState } from "react";

interface Search {
  text: string;
  key: string;
  submit: (text: string) => void;
}

const Context = createContext<Search | null>(null);

/** Owned by the signed-in shell. A reload starts over, even with the same page address. */
export function SearchTextProvider({ children }: { children: ReactNode }) {
  const instance = useId();
  const [search, setSearch] = useState({ text: "", revision: 0 });
  function submit(text: string) {
    setSearch((previous) => ({ text: text.trim(), revision: previous.revision + 1 }));
  }
  return (
    <Context value={{ text: search.text, key: instance + "-" + search.revision, submit }}>
      {children}
    </Context>
  );
}

export function useSearchText() {
  const search = use(Context);
  if (!search) throw new Error("Search needs the dashboard shell");
  return search;
}
