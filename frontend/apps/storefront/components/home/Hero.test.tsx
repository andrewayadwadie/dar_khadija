import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { HomeSectionContent } from "@/lib/api";
import { Hero } from "./Hero";

function html(element: React.ReactElement) {
  const root = document.createElement("div");
  root.innerHTML = renderToStaticMarkup(element);
  return root;
}

const hero: HomeSectionContent = {
  type: "Hero",
  title: "أناقة مُفصلة لكِ",
  subtitle: "فساتين وعبايات مختارة بعناية",
  imageUrl: "https://cdn.test/hero.webp",
  buttonLink: "/c/new",
  buttonText: "تسوّقي الآن",
};

it("puts the title, subtitle and picture of the first hero in the first paint", () => {
  const root = html(<Hero first section={hero} locale="ar" />);
  expect(root.querySelector("h1")).toHaveTextContent("أناقة مُفصلة لكِ");
  expect(root.querySelector("p")).toHaveTextContent("فساتين وعبايات مختارة بعناية");
  expect(root.querySelector("[data-reveal]")).toBeNull();

  const picture = root.querySelector("img");
  expect(picture).toHaveAttribute("src", hero.imageUrl);
  expect(picture).toHaveAttribute("fetchpriority", "high");
  expect(picture).not.toHaveAttribute("loading", "lazy");
});

it("has one button, the primary one, to the dashboard's link in her language", () => {
  const root = html(<Hero first section={hero} locale="en" />);
  const links = root.querySelectorAll("a");
  expect(links).toHaveLength(1);
  expect(links[0]).toHaveAttribute("href", "/en/c/new");
  expect(links[0]).toHaveClass("bg-primary");
  expect(links[0]).toHaveTextContent("تسوّقي الآن");
});

it("has no button without both its words and its link", () => {
  const root = html(<Hero first section={{ ...hero, buttonLink: null }} locale="ar" />);
  expect(root.querySelector("a")).toBeNull();
});

it("shows the logo floating on the moving pattern when there is no picture", () => {
  const root = html(<Hero first section={{ ...hero, imageUrl: null }} locale="ar" />);
  const pattern = root.querySelector("[aria-hidden='true'] [data-parallax] img");
  const logo = root.querySelector("[data-flutter] img");
  expect(pattern).toHaveAttribute("fetchpriority", "high");
  expect(logo).toBeTruthy();
  expect(logo).toHaveAttribute("alt", "");
  expect(root.querySelectorAll("img")).toHaveLength(2);
});

it("lets a hero lower on the page load its picture late and arrive with motion", () => {
  const root = html(<Hero first={false} section={hero} locale="ar" />);
  expect(root.querySelector("section[data-reveal]")).toBeTruthy();
  expect(root.querySelector("img")).toHaveAttribute("loading", "lazy");
  expect(root.querySelector("img")).not.toHaveAttribute("fetchpriority", "high");
});
