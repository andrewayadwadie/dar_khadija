import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FlutterLogo,
  HoverTitle,
  MagneticButton,
  MotionFallback,
  PageTransition,
  ParallaxPattern,
  PressableButton,
  Reveal,
  RevealLines,
  RevealWords,
  SectionTransition,
  Shimmer,
  Stagger,
  StaggerItem,
} from "./index";

let reduced = false;
let observers: { callback: IntersectionObserverCallback; target?: Element }[] = [];

beforeEach(() => {
  reduced = false;
  observers = [];
  vi.stubGlobal("matchMedia", () => ({
    matches: reduced,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      entry: (typeof observers)[number];
      constructor(callback: IntersectionObserverCallback) {
        this.entry = { callback };
        observers.push(this.entry);
      }
      observe(target: Element) {
        this.entry.target = target;
      }
      unobserve() {}
      disconnect() {
        observers = observers.filter((entry) => entry !== this.entry);
      }
    },
  );
});

afterEach(() => vi.unstubAllGlobals());

/** Scrolls everything to a point where this much of it is in view. */
function scrollTo(intersectionRatio: number, visibleHeight = 0) {
  act(() => {
    for (const { callback, target } of [...observers]) {
      const entry = {
        target,
        isIntersecting: intersectionRatio > 0,
        intersectionRatio,
        intersectionRect: { height: visibleHeight },
        rootBounds: { height: 1000 },
      };
      callback([entry as unknown as IntersectionObserverEntry], {} as IntersectionObserver);
    }
  });
}

/** Motion writes 0.001 for an opacity of 0. */
const isHidden = ({ style }: HTMLElement) => style.opacity !== "" && Number(style.opacity) < 0.01;

const hiddenParts = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>("[data-reveal]")].filter(
    ({ style }) => style.opacity !== "" && style.opacity !== "1",
  );

describe("Reveal", () => {
  it("rises and fades in, once a fifth of it is in view", async () => {
    render(<Reveal>قسم</Reveal>);
    const section = screen.getByText("قسم");
    expect(isHidden(section)).toBe(true);
    expect(section).toHaveStyle({ transform: "translateY(24px)" });

    scrollTo(0.1);
    expect(isHidden(section)).toBe(true);

    scrollTo(0.2);
    await waitFor(() => expect(section).toHaveStyle({ opacity: "1", transform: "none" }));
    expect(observers).toHaveLength(0);
  });

  it("also shows a section so tall that a fifth of it never fits the screen", async () => {
    render(<Reveal>قسم</Reveal>);
    scrollTo(0.05, 400);
    await waitFor(() => expect(screen.getByText("قسم")).toHaveStyle({ opacity: "1" }));
  });

  it("can be another element", () => {
    render(<Reveal as="section">قسم</Reveal>);
    expect(screen.getByText("قسم").tagName).toBe("SECTION");
  });
});

describe("RevealWords", () => {
  const title = "أناقة مُفصلة لكِ من Dar Khadija";

  it("splits by words and never inside one, so Arabic letters stay joined", () => {
    const { container } = render(<RevealWords as="h2">{title}</RevealWords>);
    const words = [...container.querySelectorAll("[data-reveal]")];
    expect(words.map((word) => word.textContent)).toEqual(title.split(" "));
  });

  it("is still one heading with the same text", () => {
    render(<RevealWords as="h2">{title}</RevealWords>);
    expect(screen.getByRole("heading", { level: 2, name: title })).toHaveTextContent(title);
  });

  it("goes from blurred to sharp", async () => {
    const { container } = render(<RevealWords as="h2">{title}</RevealWords>);
    expect(hiddenParts(container)[0]).toHaveStyle({ filter: "blur(4px)" });
    scrollTo(1);
    await waitFor(() => expect(hiddenParts(container)).toHaveLength(0), { timeout: 3000 });
    await waitFor(() =>
      expect(container.querySelector("[data-reveal]")).toHaveStyle({ filter: "none" }),
    );
  });
});

it("RevealLines keeps words whole and shows the whole text", async () => {
  const text = "فساتين وعبايات وشنط وأحذية مختارة بعناية";
  const { container } = render(<RevealLines>{text}</RevealLines>);
  expect([...container.querySelectorAll("[data-reveal]")].map((w) => w.textContent)).toEqual(
    text.split(" "),
  );
  scrollTo(1);
  await waitFor(() => expect(hiddenParts(container)).toHaveLength(0));
});

it("Stagger shows its items one after the other", async () => {
  const { container } = render(
    <Stagger as="ul">
      <StaggerItem as="li">١</StaggerItem>
      <StaggerItem as="li">٢</StaggerItem>
    </Stagger>,
  );
  expect(screen.getAllByRole("listitem")).toHaveLength(2);
  expect(hiddenParts(container)).toHaveLength(2);
  scrollTo(1);
  await waitFor(() => expect(hiddenParts(container)).toHaveLength(0));
});

it("SectionTransition starts slightly smaller and clipped", () => {
  render(<SectionTransition>قسم</SectionTransition>);
  const section = screen.getByText("قسم");
  expect(section.tagName).toBe("SECTION");
  expect(section.style.transform).toBe("scale(0.98)");
  expect(section.style.clipPath).toMatch(/^inset/);
});

it("PressableButton is a normal button", () => {
  const onClick = vi.fn();
  render(
    <PressableButton onClick={onClick} iconEnd={<svg />}>
      تسوّقي
    </PressableButton>,
  );
  const button = screen.getByRole("button", { name: "تسوّقي" });
  expect(button).toHaveAttribute("type", "button");
  fireEvent.click(button);
  expect(onClick).toHaveBeenCalledOnce();
});

it("HoverTitle hides its butterfly from screen readers", () => {
  render(<HoverTitle as="h3">فساتين</HoverTitle>);
  expect(screen.getByRole("heading", { level: 3, name: "فساتين" })).toBeInTheDocument();
});

it("Shimmer is decoration only", () => {
  const { container } = render(<Shimmer />);
  expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
});

describe("ParallaxPattern", () => {
  it("is decoration only and fills the box it is in", () => {
    const { container } = render(
      <ParallaxPattern>
        <span>نقشة</span>
      </ParallaxPattern>,
    );
    const pattern = container.firstElementChild as HTMLElement;
    expect(pattern).toHaveAttribute("aria-hidden", "true");
    expect(pattern).toHaveClass("absolute", "inset-0", "overflow-hidden");
  });

  it("is taller than its box, so moving it never shows an edge", () => {
    const { container } = render(
      <ParallaxPattern>
        <span>نقشة</span>
      </ParallaxPattern>,
    );
    expect(container.querySelector("[data-parallax]")).toHaveClass("h-[130%]");
  });
});

describe("FlutterLogo", () => {
  it("flutters while it is on screen and stops when she scrolls it away", () => {
    render(
      <FlutterLogo>
        <span>شعار</span>
      </FlutterLogo>,
    );
    const logo = screen.getByText("شعار").parentElement as HTMLElement;
    expect(logo).toHaveAttribute("data-flutter", "paused");
    scrollTo(1);
    expect(logo).toHaveAttribute("data-flutter", "running");
    scrollTo(0);
    expect(logo).toHaveAttribute("data-flutter", "paused");
  });
});

describe("with reduced motion", () => {
  beforeEach(() => {
    reduced = true;
  });

  it.each<[string, ReactNode]>([
    ["Reveal", <Reveal key="1">قسم</Reveal>],
    ["RevealWords", <RevealWords key="2">أناقة مُفصلة لكِ</RevealWords>],
    ["RevealLines", <RevealLines key="3">أناقة مُفصلة لكِ</RevealLines>],
    [
      "Stagger",
      <Stagger key="4">
        <StaggerItem>١</StaggerItem>
      </Stagger>,
    ],
    ["SectionTransition", <SectionTransition key="5">قسم</SectionTransition>],
    ["PageTransition", <PageTransition key="6">صفحة</PageTransition>],
  ])("%s only fades", async (_name, element) => {
    const { container } = render(element);
    const parts = [...container.querySelectorAll<HTMLElement>("[data-reveal]")];
    const moves = () =>
      parts.filter(
        ({ style }) =>
          !["", "none"].includes(style.transform) ||
          !["", "none", "blur(0px)"].includes(style.filter) ||
          !["", "none"].includes(style.clipPath),
      );

    expect(moves()).toEqual([]);
    scrollTo(1);
    expect(moves()).toEqual([]);
    await waitFor(() => expect(hiddenParts(container)).toHaveLength(0));
    expect(moves()).toEqual([]);
  });

  it("drops the movement that the server has already written", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const page = <Reveal>قسم</Reveal>;
    reduced = false;
    container.innerHTML = renderToString(page);
    expect(container.firstElementChild).toHaveStyle({ transform: "translateY(24px)" });

    reduced = true;
    const onRecoverableError = vi.fn();
    const root = await act(async () => hydrateRoot(container, page, { onRecoverableError }));
    scrollTo(1);
    await waitFor(() =>
      expect(container.firstElementChild).toHaveStyle({ opacity: "1", transform: "none" }),
    );
    expect(onRecoverableError).not.toHaveBeenCalled();
    act(() => root.unmount());
    container.remove();
  });

  it("ParallaxPattern stays where it is", () => {
    const { container } = render(
      <ParallaxPattern>
        <span>نقشة</span>
      </ParallaxPattern>,
    );
    act(() => window.dispatchEvent(new Event("scroll")));
    const layer = container.querySelector("[data-parallax]") as HTMLElement;
    expect(layer.style.transform).toMatch(/^(none)?$/);
  });

  it("FlutterLogo has no loop at all", () => {
    render(
      <FlutterLogo>
        <span>شعار</span>
      </FlutterLogo>,
    );
    scrollTo(1);
    const logo = screen.getByText("شعار").parentElement as HTMLElement;
    expect(logo).not.toHaveAttribute("data-flutter");
    expect(logo.style.transform).toBe("");
  });

  it("MagneticButton stays where it is", () => {
    const { container } = render(
      <MagneticButton>
        <button>تسوّقي</button>
      </MagneticButton>,
    );
    fireEvent.pointerMove(screen.getByRole("button"), {
      clientX: 40,
      clientY: 40,
      pointerType: "mouse",
    });
    expect((container.firstElementChild as HTMLElement).style.transform).toMatch(/^(none)?$/);
  });
});

it("MotionFallback shows everything when JavaScript is off", () => {
  const html = renderToString(<MotionFallback />);
  expect(html).toMatch(/^<noscript><style>\[data-reveal\]/);
});
