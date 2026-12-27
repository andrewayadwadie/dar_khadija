"use client";

import { type ReactNode, useTransition } from "react";
import mark from "../../icons/favicon.png";
import { buttonClasses } from "../button-classes";

export interface ErrorScreenProps {
  title: string;
  /** What is safe and what to do now, never what went wrong technically. */
  text: string;
  retryLabel: string;
  /** Loads the page again. The button waits until that is done. */
  onRetry: () => void;
  homeLabel: string;
  homeHref: string;
  /** More ways on, between the two buttons. */
  children?: ReactNode;
}

/** Whoever cannot see the page hears that something else stands there now, and Tab goes on from here. */
const focus = (heading: HTMLElement | null) => heading?.focus();

/**
 * In the place of a page that broke (016). Every page downloads it beforehand (app/global-error.tsx), and it has to
 * work when the rest does not. That is why it takes neither the image nor the link of Next.js: the small mark is the
 * one of the browser's tab, and the way home loads the page anew, so whatever broke is gone.
 */
export function ErrorScreen({
  title,
  text,
  retryLabel,
  onRetry,
  homeLabel,
  homeHref,
  children,
}: ErrorScreenProps) {
  const [isTrying, startTrying] = useTransition();

  return (
    <section className="m-auto flex max-w-max flex-col items-center gap-4 px-4 py-16 text-center md:px-6 md:py-24">
      {/* eslint-disable-next-line @next/next/no-img-element -- see above */}
      <img src={mark.src} alt="" width={96} height={96} />
      <h1
        ref={focus}
        tabIndex={-1}
        className="font-display text-heading-1 text-ink-heading outline-none md:text-display-lg"
      >
        {title}
      </h1>
      <p className="max-w-130 text-body-lg text-balance text-ink-muted">{text}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <button
          type="button"
          aria-disabled={isTrying || undefined}
          aria-busy={isTrying || undefined}
          onClick={() => !isTrying && startTrying(onRetry)}
          className={buttonClasses({ size: "lg", loading: isTrying })}
        >
          {retryLabel}
        </button>
        {children}
        <a href={homeHref} className={buttonClasses({ size: "lg", variant: "ghost" })}>
          {homeLabel}
        </a>
      </div>
    </section>
  );
}
