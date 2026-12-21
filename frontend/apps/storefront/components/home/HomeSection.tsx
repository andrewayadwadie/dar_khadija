import { HoverTitle, RevealLines, RevealWords, SectionTransition } from "@dar-khadija/motion";
import Link from "next/link";
import type { ReactNode } from "react";

interface TitleProps {
  first?: boolean;
  title?: string | null;
  href?: string;
}

export function HomeTitle({ first, title, href, hero }: TitleProps & { hero?: boolean }) {
  if (!title) return null;
  const words = first ? title : <RevealWords>{title}</RevealWords>;
  const Heading = hero ? "h1" : "h2";
  const size = hero ? "text-display-lg md:text-display-xl" : "text-heading-2";
  return (
    <Heading className={`font-display wrap-anywhere text-ink-heading ${size}`}>
      {href ? (
        <Link href={href} prefetch={false}>
          <HoverTitle as="span">{words}</HoverTitle>
        </Link>
      ) : (
        words
      )}
    </Heading>
  );
}

/** Body text: in the first paint for the first section, faded in line by line for the rest. */
export function HomeText({
  first,
  className = "",
  children,
}: {
  first?: boolean;
  className?: string;
  children?: string | null;
}) {
  if (!children) return null;
  const classes = `wrap-anywhere ${className}`;
  return first ? (
    <p className={classes}>{children}</p>
  ) : (
    <RevealLines className={classes}>{children}</RevealLines>
  );
}

export function HomeSection({
  first,
  title,
  href,
  className = "",
  children,
}: TitleProps & { className?: string; children?: ReactNode }) {
  const content = (
    <>
      <HomeTitle first={first} title={title} href={href} />
      {children}
    </>
  );
  if (first) return <section className={className}>{content}</section>;

  return (
    <div className="relative min-w-0">
      <svg
        aria-hidden="true"
        viewBox="0 0 100 10"
        preserveAspectRatio="none"
        className="absolute inset-x-[15%] -top-6 h-3 w-[70%] fill-surface-brand"
      >
        <path d="M0 10 Q50 -9 100 10 Q50 2 0 10Z" />
      </svg>
      <SectionTransition className={className}>{content}</SectionTransition>
    </div>
  );
}
