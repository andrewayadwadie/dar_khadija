"use client";

import { useLayoutEffect } from "react";
import { theme } from "./theme";
import { THEME_KEY } from "./theme-key";

/** Runs before the first paint, so it is plain JavaScript written into the page. */
const script = `(function(){var t;try{t=localStorage.getItem("${THEME_KEY}")}catch(e){}
if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";
document.documentElement.setAttribute("data-theme",t)})()`;

/** Put in <head>. <html> needs suppressHydrationWarning, because this changes it. */
export function ThemeScript() {
  // When the browser builds the whole page itself, as after notFound(), the script does not run.
  useLayoutEffect(() => theme.refresh(), []);

  return (
    <script
      // Already run by then; any other type keeps React from warning about it.
      type={typeof window === "undefined" ? undefined : "application/json"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: script }}
    />
  );
}
