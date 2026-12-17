"use client";

import type { components } from "@dar-khadija/api-client";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import type { StringKey } from "../locale/strings";
import { Icon, type IconProps } from "./Icon";

export type SocialPlatform = components["schemas"]["SocialPlatform"];

const platforms: Record<SocialPlatform, { icon: IconProps["name"]; name: StringKey }> = {
  Instagram: { icon: "instagram", name: "instagram" },
  Facebook: { icon: "facebook", name: "facebook" },
  TikTok: { icon: "tiktok", name: "tiktok" },
  Snapchat: { icon: "snapchat", name: "snapchat" },
  YouTube: { icon: "youtube", name: "youtube" },
  X: { icon: "x", name: "x" },
  Pinterest: { icon: "pinterest", name: "pinterest" },
  Threads: { icon: "threads", name: "threads" },
  Other: { icon: "globe", name: "otherSite" },
};

/** All of them, the ones used most in Egypt first. */
export const socialPlatforms = Object.keys(platforms) as SocialPlatform[];

/** What a platform is called: "إنستجرام" or "Instagram". */
export function useSocialName(locale?: Locale) {
  const { t } = useLocale(locale);
  return (platform: SocialPlatform) => t(platforms[platform].name);
}

export interface SocialIconProps extends Omit<IconProps, "name" | "filled"> {
  platform: SocialPlatform;
}

/** Silent for screen readers unless it has a label, as <Icon> is. */
export function SocialIcon({ platform, ...rest }: SocialIconProps) {
  return <Icon {...rest} name={platforms[platform].icon} />;
}
