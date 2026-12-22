// The small build: it runs the browser's own animations, so it moves CSS properties (`scale`,
// `translate`, `opacity`), not Motion's `x` and `y`, and a spring is passed in as `type: spring`.
export { animate } from "motion/mini";
export { spring } from "motion/react";
export { FlutterLogo } from "./FlutterLogo";
export { HoverTitle, type HoverTitleProps } from "./HoverTitle";
export { MagneticButton } from "./MagneticButton";
export { MotionFallback } from "./MotionFallback";
export { PageTransition } from "./PageTransition";
export { ParallaxPattern } from "./ParallaxPattern";
export { PressableButton, type PressableButtonProps } from "./PressableButton";
export { Reveal, type RevealProps } from "./Reveal";
export { RevealLines } from "./RevealLines";
export { RevealWords } from "./RevealWords";
export { SectionTransition, type SectionTransitionProps } from "./SectionTransition";
export { Shimmer } from "./Shimmer";
export { Stagger, StaggerItem, type StaggerItemProps, type StaggerProps } from "./Stagger";
export type { RevealTextProps } from "./text";
export { useReducedMotionSafe } from "./use-reduced-motion-safe";
