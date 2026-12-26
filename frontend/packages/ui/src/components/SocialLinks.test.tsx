import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { SocialLinks } from "./SocialLinks";

const links = [
  { platform: "TikTok", url: "https://tiktok.com/@dk" },
  { platform: "Instagram", url: "https://instagram.com/dk" },
  { platform: "Instagram", url: "https://instagram.com/dk.kids" },
] as const;

it("names each link in the language of the page and keeps their order", () => {
  const { rerender } = render(<SocialLinks links={[...links]} />);
  const names = () => screen.getAllByRole("link").map((link) => link.getAttribute("aria-label"));
  expect(names()).toEqual(["تيك توك", "إنستجرام", "إنستجرام"]);

  rerender(<SocialLinks links={[...links]} locale="en" />);
  expect(names()).toEqual(["TikTok", "Instagram", "Instagram"]);
});

it("opens another site in a tab of its own", () => {
  render(<SocialLinks links={[links[0]]} />);

  const link = screen.getByRole("link", { name: "تيك توك" });
  expect(link).toHaveAttribute("href", "https://tiktok.com/@dk");
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
});

it("leaves nothing behind without links", () => {
  const { container } = render(<SocialLinks links={[]} />);
  expect(container).toBeEmptyDOMElement();
});

it("draws its circles for the surface it stands on", () => {
  const { rerender } = render(<SocialLinks links={[links[0]]} />);
  expect(screen.getByRole("link").className).toContain("border-line-strong");

  rerender(<SocialLinks links={[links[0]]} surface="inverse" />);
  expect(screen.getByRole("link").className).toContain("border-on-inverse/30");
});
