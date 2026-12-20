"use client";

import {
  FlutterLogo,
  HoverTitle,
  MagneticButton,
  ParallaxPattern,
  PressableButton,
  Reveal,
  RevealLines,
  RevealWords,
  SectionTransition,
  Shimmer,
  Stagger,
  StaggerItem,
} from "@dar-khadija/motion";
import Image from "next/image";
import logoMark from "../brand/logo-mark-transparent.png";
import pattern from "../brand/pattern-background.png";
import { Button, Icon } from "../src";
import { Example, Group, useSample } from "./Example";

const box = "rounded-md bg-surface-brand p-6 text-ink";

/** PageTransition is not here: it runs when she goes from page to page in the app itself. */
export function Motion() {
  const text = useSample();

  return (
    <Group title={text.groups.motion}>
      <Example name="Reveal">
        <Reveal className={box}>{text.reveal}</Reveal>
      </Example>
      <Example name="RevealWords">
        <RevealWords as="h3" className="font-display text-heading-1 text-ink-heading">
          {text.revealTitle}
        </RevealWords>
      </Example>
      <Example name="RevealLines">
        <RevealLines className="max-w-115 text-body-lg">{text.revealText}</RevealLines>
      </Example>
      <Example name="Stagger">
        <Stagger as="ul" className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {text.products.map(({ name }) => (
            <StaggerItem key={name} as="li" className={box}>
              {name}
            </StaggerItem>
          ))}
        </Stagger>
      </Example>
      <Example name="SectionTransition">
        <SectionTransition className={`${box} grid min-h-60 place-items-center`}>
          {text.transition}
        </SectionTransition>
      </Example>
      <Example name="ParallaxPattern">
        <div className="relative isolate h-60 overflow-hidden rounded-md bg-surface-brand">
          <ParallaxPattern className="-z-1 opacity-60">
            <Image src={pattern} alt="" fill sizes="100vw" className="object-cover" />
          </ParallaxPattern>
        </div>
      </Example>
      <Example name="FlutterLogo">
        <FlutterLogo className="w-24">
          <Image src={logoMark} alt="" sizes="96px" className="h-auto w-full" />
        </FlutterLogo>
      </Example>
      <Example name="HoverTitle" className="ps-10!">
        <HoverTitle as="h3" className="font-display text-heading-2 text-ink-heading">
          {text.groups.shop}
        </HoverTitle>
      </Example>
      <Example name="MagneticButton">
        <MagneticButton>
          <Button variant="outline">{text.seeNew}</Button>
        </MagneticButton>
      </Example>
      <Example name="PressableButton">
        <PressableButton
          className="rounded-md bg-surface-brand px-6 py-4 font-semibold text-ink"
          iconEnd={<Icon name="arrow-end" />}
        >
          {text.seeAll}
        </PressableButton>
      </Example>
      <Example name="Shimmer">
        <Shimmer className="h-12 rounded-md" />
      </Example>
    </Group>
  );
}
