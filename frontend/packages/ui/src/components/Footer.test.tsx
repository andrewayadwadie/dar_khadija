import { render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Footer, type FooterProps } from "./Footer";
import { SocialIcon, socialPlatforms } from "./SocialIcon";
import { WhatsAppButton } from "./WhatsAppButton";

vi.mock("next/navigation", () => ({ usePathname: () => "/ar" }));

const columns = [{ title: "تسوّقي", links: [{ label: "وصل حديثاً", href: "/ar/c/new" }] }];
const open = (props: Partial<FooterProps> = {}) => render(<Footer columns={columns} {...props} />);

it("shows every contact detail, with numbers from left to right", () => {
  open({
    contact: {
      whatsApp: "+201012345678",
      phones: [
        { label: "خدمة العملاء", number: "+201012345678" },
        { label: "الطلبات", number: "+201123456789" },
      ],
      address: "١٢ شارع التحرير",
      mapUrl: "https://maps.example.com/store",
      workingHours: "يومياً من ١٠ ص",
    },
  });

  const chat = screen.getByRole("link", { name: "+20 10 1234 5678" });
  expect(chat).toHaveAttribute("href", "https://wa.me/201012345678");
  expect(chat).toHaveAttribute("dir", "ltr");
  const call = screen.getByRole("link", { name: "+20 11 2345 6789" });
  expect(call).toHaveAttribute("href", "tel:+201123456789");
  expect(call).toHaveAttribute("dir", "ltr");
  // The WhatsApp line already has it.
  expect(screen.queryByText(/خدمة العملاء/)).not.toBeInTheDocument();
  expect(screen.getByText(/١٢ شارع التحرير/)).toBeVisible();
  expect(screen.getByRole("link", { name: "افتحي الخريطة" })).toHaveAttribute(
    "href",
    "https://maps.example.com/store",
  );
  expect(screen.getByText("يومياً من ١٠ ص")).toBeVisible();
});

it.each([
  ["no contact details", undefined],
  ["only empty ones", { whatsApp: null, phones: [], address: null, mapUrl: null }],
])("leaves the whole contact part out with %s", (_name, contact) => {
  open({ contact });

  expect(screen.queryByRole("heading", { name: "تواصلي معنا" })).not.toBeInTheDocument();
});

it("shows only the lines that are filled", () => {
  open({ contact: { workingHours: "يومياً" } });

  const part = screen.getByRole("heading", { name: "تواصلي معنا" }).parentElement as HTMLElement;
  expect(within(part).getAllByRole("listitem")).toHaveLength(1);
});

it("names the social links and keeps their order", () => {
  open({
    social: [
      { platform: "TikTok", url: "https://tiktok.com/@dk" },
      { platform: "Instagram", url: "https://instagram.com/dk" },
    ],
  });

  const names = screen
    .getAllByRole("link")
    .filter((link) => link.getAttribute("target") === "_blank")
    .map((link) => link.getAttribute("aria-label"));
  expect(names).toEqual(["تيك توك", "إنستجرام"]);
});

it("has an icon of its own for each of the nine platforms", () => {
  const { container } = render(
    socialPlatforms.map((platform) => <SocialIcon key={platform} platform={platform} />),
  );

  const drawings = [...container.querySelectorAll("svg")].map((icon) => icon.innerHTML);
  expect(new Set(drawings).size).toBe(9);
});

it("opens a WhatsApp chat in English too", () => {
  render(<WhatsAppButton phone="+201012345678" locale="en" />);

  expect(screen.getByRole("link", { name: "Order on WhatsApp" })).toHaveAttribute(
    "href",
    "https://wa.me/201012345678",
  );
});
