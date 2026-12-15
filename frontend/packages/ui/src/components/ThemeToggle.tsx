"use client";

import { type Locale, useLocale } from "../locale/LocaleProvider";
import { type ThemeName, useTheme } from "../theme/theme";
import { IconButton, type IconButtonProps } from "./IconButton";

export interface ThemeToggleProps {
  value?: ThemeName;
  onChange?: (next: ThemeName) => void;
  variant?: IconButtonProps["variant"];
  size?: IconButtonProps["size"];
  locale?: Locale;
  className?: string;
}

export function ThemeToggle({ value, onChange, locale, ...rest }: ThemeToggleProps) {
  const { t } = useLocale(locale);
  const [theme, setTheme] = useTheme();
  const isDark = (value ?? theme) === "dark";

  return (
    <IconButton
      {...rest}
      icon={isDark ? "sun" : "moon"}
      label={t(isDark ? "themeToLight" : "themeToDark")}
      onClick={() => (onChange ?? setTheme)(isDark ? "light" : "dark")}
    />
  );
}
