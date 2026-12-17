import { BidiText } from "@dar-khadija/i18n";
import { Reveal, Stagger, StaggerItem } from "@dar-khadija/motion";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { isElement, isTag, isText, type Node, readCards, type Section } from "@/lib/rich-content";
import { StoredImage } from "./StoredImage";

export interface RichContentProps {
  sections: Section[];
  /** One column to read, or the wide sections of the about page: pictures beside texts, and cards. */
  look: "text" | "story";
}

const heading2 = "font-display text-heading-2 text-ink-heading md:text-heading-1";

/**
 * A text from the dashboard. The API has already cleaned it; here only known elements are drawn, so
 * anything else would be shown as plain text and never run. It takes its direction from the page.
 */
export function RichContent({ sections, look }: RichContentProps) {
  if (look === "text") {
    return (
      <div className="grid grid-cols-1 gap-8 wrap-anywhere">
        {sections.map((section, index) => (
          <Appearing key={index} atOnce={index === 0}>
            <Blocks
              nodes={section.heading ? [section.heading, ...section.blocks] : section.blocks}
            />
          </Appearing>
        ))}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-16 wrap-anywhere lg:gap-24">
      {sections.map((section, index) => (
        <StorySection key={index} section={section} />
      ))}
    </div>
  );
}

/** The first section is on screen from the start and does not move. */
function Appearing({ atOnce, children }: { atOnce: boolean; children: ReactNode }) {
  const className = "grid grid-cols-1 gap-4";
  if (atOnce) return <section className={className}>{children}</section>;
  return (
    <Reveal as="section" className={className}>
      {children}
    </Reveal>
  );
}

function StorySection({ section }: { section: Section }) {
  const cards = readCards(section);
  if (cards) {
    return (
      <section className="grid grid-cols-1 gap-8">
        {section.heading && (
          <Reveal className="text-center">
            <Blocks nodes={[section.heading]} />
          </Reveal>
        )}
        <Stagger className="grid gap-5 md:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]">
          {cards.map((card, index) => (
            <StaggerItem
              key={index}
              className="grid content-start gap-2 rounded-lg border border-line bg-surface-raised p-6"
            >
              <Blocks nodes={[card.heading, ...card.blocks]} />
            </StaggerItem>
          ))}
        </Stagger>
      </section>
    );
  }

  const picture = section.blocks.find((block) => isElement(block, "img"));
  const others = section.blocks.filter((block) => block !== picture);
  const words = section.heading ? [section.heading, ...others] : others;
  if (!picture || words.length === 0) {
    return (
      <Reveal as="section" className="mx-auto grid w-full max-w-narrow grid-cols-1 gap-4">
        <Blocks nodes={picture ? [picture] : words} />
      </Reveal>
    );
  }
  return (
    <section className="grid grid-cols-1 items-center gap-8 lg:grid-cols-2 lg:gap-12">
      <Reveal className="grid grid-cols-1 gap-4">
        <Blocks nodes={words} />
      </Reveal>
      <Reveal delay={0.1}>
        <Blocks nodes={[picture]} />
      </Reveal>
    </section>
  );
}

const Blocks = ({ nodes }: { nodes: Node[] }) =>
  nodes.map((node, index) => <Block key={index} node={node} />);

function Block({ node }: { node: Node }): ReactNode {
  if (isText(node)) return <BidiText>{node.data}</BidiText>;
  if (!isTag(node)) return null;

  const inside = <Blocks nodes={node.children} />;
  switch (node.name) {
    case "h2":
      return <h2 className={heading2}>{inside}</h2>;
    case "h3":
      return <h3 className="font-display text-heading-3 text-ink-heading">{inside}</h3>;
    case "p":
      return <p className="text-body-lg">{inside}</p>;
    case "ul":
      return <ul className="grid list-disc gap-2 ps-6 text-body-lg">{inside}</ul>;
    case "ol":
      return <ol className="grid list-decimal gap-2 ps-6 text-body-lg">{inside}</ol>;
    case "li":
      return <li>{inside}</li>;
    case "strong":
      return <strong className="font-semibold">{inside}</strong>;
    case "em":
      return <em>{inside}</em>;
    case "br":
      return <br />;
    case "a":
      return <TextLink href={node.attribs.href ?? ""}>{inside}</TextLink>;
    case "img":
      return <Picture {...node.attribs} />;
    default:
      return <Fragment>{inside}</Fragment>;
  }
}

function TextLink({ href, children }: { href: string; children: ReactNode }) {
  const className = "text-accent-text underline underline-offset-4";
  if (/^\/(?![/\\])/.test(href)) {
    return (
      <Link href={href} prefetch={false} className={className}>
        {children}
      </Link>
    );
  }
  if (!/^(https|mailto|tel):/i.test(href)) return children;
  return (
    <a href={href} className={className}>
      {children}
    </a>
  );
}

/** Its size comes with it, so the text below does not jump when it arrives. */
function Picture({ src, alt = "", width, height }: Record<string, string | undefined>) {
  if (!src) return null;
  const size = { width: Number(width), height: Number(height) };
  const sizes = "(min-width: 1024px) 50vw, 100vw";

  if (size.width > 0 && size.height > 0) {
    return (
      <StoredImage src={src} alt={alt} {...size} sizes={sizes} className="h-auto rounded-xl" />
    );
  }
  return (
    <span className="relative block aspect-[4/3] w-full">
      <StoredImage src={src} alt={alt} fill sizes={sizes} className="rounded-xl object-contain" />
    </span>
  );
}
