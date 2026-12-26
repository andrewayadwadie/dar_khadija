"use client";

import { CalendarDays } from "lucide-react";
import {
  AnnouncementBar,
  Avatar,
  Badge,
  type BadgeProps,
  Button,
  Footer,
  Header,
  Icon,
  IconButton,
  type IconName,
  iconNames,
  LanguageSwitch,
  Price,
  Rating,
  SocialIcon,
  SocialLinks,
  socialPlatforms,
  ThemeToggle,
  useSocialName,
  WhatsAppButton,
} from "../src";
import { Example, Group, row, useSample } from "./Example";

export function Layout() {
  const text = useSample();
  const nameOf = useSocialName();
  const links = text.nav.map((label, index) => ({ label, href: `#link-${index}` }));
  const social = socialPlatforms.map((platform) => ({ platform, url: `#${platform}` }));

  return (
    <Group title={text.groups.layout}>
      <Example name="AnnouncementBar" className="p-0!">
        <AnnouncementBar>{text.announcement}</AnnouncementBar>
      </Example>
      <Example name="Header" className="p-0!">
        <Header
          homeHref="#"
          nav={[...links, { label: text.sale, href: "#sale", sale: true }]}
          searchHref="#"
          accountHref="#"
          wishHref="#"
          cartHref="#"
          cartCount={2}
        />
      </Example>
      <Example name="Footer" className="p-0!">
        <Footer
          columns={[
            { title: text.groups.shop, links },
            { title: text.help, links: [{ label: text.delivery, href: "#" }] },
          ]}
          contact={{
            whatsApp: "+201012345678",
            phones: [
              { label: text.help, number: "+201012345678" },
              { label: text.phoneOrders, number: "+201123456789" },
              { label: text.landline, number: "+20233456789" },
            ],
            address: text.address,
            mapUrl: "https://maps.google.com",
            workingHours: text.hours,
          }}
          social={social}
          legal={text.legal}
        />
      </Example>
      <Example name="WhatsAppButton">
        <WhatsAppButton phone="+201012345678" text={text.whatsAppText} className="static!" />
      </Example>
      <Example name="SocialIcon" className={row}>
        {socialPlatforms.map((platform) => (
          <SocialIcon key={platform} platform={platform} label={nameOf(platform)} size={24} />
        ))}
      </Example>
      <Example name="SocialLinks">
        <SocialLinks links={social} />
      </Example>
    </Group>
  );
}

export function Basics() {
  const text = useSample();

  return (
    <Group title={text.groups.basics}>
      <Example name="Button" className="grid gap-4">
        <div className={row}>
          <Button iconEnd="arrow-end">{text.shopNow}</Button>
          <Button variant="secondary">{text.buyNow}</Button>
          <Button variant="outline">{text.seeNew}</Button>
          <Button variant="ghost">{text.seeAll}</Button>
          <Button variant="link" href="#">
            {text.seeAll}
          </Button>
        </div>
        <div className={row}>
          <Button size="sm">{text.shopNow}</Button>
          <Button size="lg" iconStart="bag">
            {text.shopNow}
          </Button>
          <Button loading>{text.loading}</Button>
          <Button disabled>{text.disabled}</Button>
        </div>
      </Example>
      <Example name="IconButton" className={row}>
        <IconButton icon="search" label={text.searchLabel} />
        <IconButton icon="filter" label={text.seeAll} variant="outline" />
        <IconButton icon="heart" label={text.seeNew} variant="soft" active />
        <IconButton icon="bag" label={text.groups.shop} count={120} />
        <IconButton icon="trash" label={text.modalTitle} size="sm" variant="outline" />
      </Example>
      <Example name="Icon" className={row}>
        {iconNames.map((name: IconName) => (
          <Icon key={name} name={name} size={24} />
        ))}
        <Icon name={CalendarDays} size={24} />
      </Example>
      <Example name="LanguageSwitch" className={row}>
        <LanguageSwitch />
        <LanguageSwitch variant="compact" />
        <LanguageSwitch variant="segmented" />
      </Example>
      <Example name="ThemeToggle" className={row}>
        <ThemeToggle />
        <ThemeToggle variant="outline" />
        <ThemeToggle variant="soft" size="sm" />
      </Example>
      <Example name="Badge" className={row}>
        {Object.entries(text.badges).map(([tone, label]) => (
          <Badge key={tone} tone={tone as BadgeProps["tone"]}>
            {label}
          </Badge>
        ))}
      </Example>
      <Example name="Avatar" className={row}>
        <Avatar name={text.person} size="sm" tone="accent" />
        <Avatar name={text.person} />
        <Avatar name={text.person} size="lg" />
      </Example>
      <Example name="Price" className="grid justify-items-start gap-3">
        <Price amount={890} size="sm" />
        <Price amount={1295} compareAt={1650} />
        <Price amount={1295.5} compareAt={1650} size="lg" />
      </Example>
      <Example name="Rating" className={row}>
        <Rating value={4.5} count={38} />
        <Rating value={3} size={24} />
      </Example>
    </Group>
  );
}
