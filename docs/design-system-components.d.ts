import type * as React from 'react';

export type IconName = 'bag' | 'heart' | 'search' | 'user' | 'menu' | 'close' | 'plus' | 'minus' | 'check' | 'chevron-down' | 'chevron-end' | 'arrow-end' | 'truck' | 'trash' | 'info' | 'alert' | 'hanger' | 'filter' | 'star' | 'sun' | 'moon' | 'globe';
/** 'ar' (RTL, default) or 'en' (LTR); 'ar-EG' / 'en-EG' also accepted. */
export type Locale = 'ar' | 'en' | 'ar-EG' | 'en-EG';
export type ThemeName = 'light' | 'dark';

/* ---------- Language ---------- */
export interface LocaleValue { lang: 'ar' | 'en'; dir: 'rtl' | 'ltr'; digits: 'arab' | 'latn'; numberLocale: string; t(key: keyof typeof strings.ar): string; num(n: number, opts?: Intl.NumberFormatOptions): string; money(n: number, currency?: string): string; setLocale(next: 'ar' | 'en'): void }
export interface LocaleProviderProps { locale?: Locale; defaultLocale?: Locale; onLocaleChange?: (next: 'ar' | 'en') => void; digits?: 'arab' | 'latn'; syncDocument?: boolean; className?: string; children?: React.ReactNode }
export declare function LocaleProvider(props: LocaleProviderProps): React.ReactElement;
export declare function useLocale(locale?: Locale): LocaleValue;
export declare const strings: { ar: Record<string, string>; en: Record<string, string> };
export declare function applyDocumentLocale(lang: 'ar' | 'en'): void;

export interface LanguageSwitchProps { variant?: 'button' | 'compact' | 'segmented'; onChange?: (next: 'ar' | 'en') => void; syncDocument?: boolean; locale?: Locale; className?: string }
export declare function LanguageSwitch(props: LanguageSwitchProps): React.ReactElement;

/* ---------- Theme ---------- */
export declare const theme: {
  /** saved preference */ preference(): ThemeName | 'system';
  /** theme in effect */ get(): ThemeName;
  set(mode: ThemeName | 'system'): ThemeName;
  /** call once on load: applies the saved choice or the device setting */ init(): ThemeName;
  subscribe(fn: (t: ThemeName) => void): () => void;
};
export declare function useTheme(): [ThemeName, (mode: ThemeName | 'system') => void];
export interface ThemeToggleProps { value?: ThemeName; onChange?: (next: ThemeName) => void; variant?: 'ghost' | 'outline' | 'soft'; size?: 'sm' | 'md'; locale?: Locale; className?: string }
export declare function ThemeToggle(props: ThemeToggleProps): React.ReactElement;
export interface ColorOption { name: string; hex: string; disabled?: boolean }

export interface IconProps { name: IconName; size?: number; filled?: boolean; label?: string; className?: string }
export declare function Icon(props: IconProps): React.ReactElement;

export interface ButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'link';
  size?: 'sm' | 'md' | 'lg';
  block?: boolean;
  loading?: boolean;
  iconStart?: IconName;
  iconEnd?: IconName;
  href?: string;
  children?: React.ReactNode;
}
export declare function Button(props: ButtonProps): React.ReactElement;

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName;
  locale?: Locale;
  label: string;
  variant?: 'ghost' | 'outline' | 'soft';
  size?: 'sm' | 'md';
  count?: number;
  active?: boolean;
}
export declare function IconButton(props: IconButtonProps): React.ReactElement;

export interface BadgeProps { tone?: 'neutral' | 'brand' | 'new' | 'sale' | 'hot' | 'success' | 'warning' | 'danger'; children?: React.ReactNode; className?: string }
export declare function Badge(props: BadgeProps): React.ReactElement;

export interface PriceProps { amount: number; compareAt?: number; size?: 'sm' | 'md' | 'lg'; locale?: Locale; currency?: string; showDiscount?: boolean; className?: string }
export declare function Price(props: PriceProps): React.ReactElement;

export interface RatingProps { value: number; count?: number; size?: number; label?: string; locale?: Locale }
export declare function Rating(props: RatingProps): React.ReactElement;

export interface TextFieldProps extends React.InputHTMLAttributes<HTMLInputElement> { label?: string; hint?: string; error?: string; iconStart?: IconName }
export declare function TextField(props: TextFieldProps): React.ReactElement;

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> { label?: string; hint?: string; error?: string; placeholder?: string; options: Array<string | { value: string; label: string }> }
export declare function Select(props: SelectProps): React.ReactElement;

export interface CheckboxProps extends React.InputHTMLAttributes<HTMLInputElement> { label: React.ReactNode; description?: React.ReactNode }
export declare function Checkbox(props: CheckboxProps): React.ReactElement;

export interface QuantityStepperProps { value?: number; defaultValue?: number; onChange?: (n: number) => void; min?: number; max?: number; size?: 'sm' | 'md'; label?: string; locale?: Locale }
export declare function QuantityStepper(props: QuantityStepperProps): React.ReactElement;

export interface SizePickerProps { sizes: Array<string | { label: string; disabled?: boolean }>; value?: string; defaultValue?: string; onChange?: (size: string) => void; label?: string; action?: React.ReactNode }
export declare function SizePicker(props: SizePickerProps): React.ReactElement;

export interface ColorSwatchesProps { colors: ColorOption[]; value?: string; defaultValue?: string; onChange?: (name: string) => void; label?: string; size?: 'sm' | 'md' }
export declare function ColorSwatches(props: ColorSwatchesProps): React.ReactElement;

export interface ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> { locale?: Locale; selected?: boolean; onRemove?: () => void; removeLabel?: string; children?: React.ReactNode }
export declare function Chip(props: ChipProps): React.ReactElement;

export interface TabsProps { tabs: Array<{ id: string; label: string; content?: React.ReactNode }>; value?: string; defaultValue?: string; onChange?: (id: string) => void }
export declare function Tabs(props: TabsProps): React.ReactElement;

export interface BreadcrumbsProps { items: Array<{ label: string; href?: string }>; label?: string; locale?: Locale }
export declare function Breadcrumbs(props: BreadcrumbsProps): React.ReactElement;

export interface AlertProps { locale?: Locale; tone?: 'info' | 'success' | 'warning' | 'danger'; title?: string; children?: React.ReactNode; action?: React.ReactNode; onClose?: () => void; closeLabel?: string; className?: string }
export declare function Alert(props: AlertProps): React.ReactElement;

export interface AnnouncementBarProps { children: React.ReactNode; link?: { label: string; href?: string }; icon?: IconName | false }
export declare function AnnouncementBar(props: AnnouncementBarProps): React.ReactElement;

export interface HeaderProps { logoSrc?: string; brandName?: string; homeHref?: string; nav?: Array<{ label: string; href?: string; active?: boolean; sale?: boolean }>; cartCount?: number; wishCount?: number; onCart?: () => void; search?: boolean; searchPlaceholder?: string; languageSwitch?: boolean; onLocaleChange?: (next: 'ar' | 'en') => void; syncDocument?: boolean; themeToggle?: boolean; theme?: ThemeName; onThemeChange?: (next: ThemeName) => void; locale?: Locale }
export declare function Header(props: HeaderProps): React.ReactElement;

export interface ProductCardProps {
  name: string; price: number; images?: Array<{ url: string; width?: number; height?: number; alt: string; blurDataURL?: string }>; href?: string; category?: string; compareAt?: number;
  badge?: { tone: BadgeProps['tone']; label: string }; rating?: { value: number; count?: number }; colors?: ColorOption[];
  wished?: boolean; onWish?: (wished: boolean) => void; onAdd?: () => void; addLabel?: string; soldOut?: boolean; locale?: Locale; currency?: string;
}
export declare function ProductCard(props: ProductCardProps): React.ReactElement;

export interface CartItemProps { name: string; price: number; quantity?: number; onQuantity?: (n: number) => void; onRemove?: () => void; image?: string; variant?: string; compareAt?: number; max?: number; note?: string; locale?: Locale; currency?: string }
export declare function CartItem(props: CartItemProps): React.ReactElement;

export interface OrderSummaryProps { /** numeric values are formatted in the page language; negatives show a minus */ lines: Array<{ label: string; value: number | string; tone?: 'discount' | 'success' }>; total: number; title?: string; totalLabel?: string; promo?: React.ReactNode; note?: string; ctaLabel?: string; onCheckout?: () => void; locale?: Locale; currency?: string; children?: React.ReactNode }
export declare function OrderSummary(props: OrderSummaryProps): React.ReactElement;

export interface FooterProps { columns: Array<{ title: string; links: Array<{ label: string; href?: string }> }>; logoSrc?: string; brandName?: string; tagline?: string; legal?: React.ReactNode; settings?: boolean; onLocaleChange?: (next: 'ar' | 'en') => void; syncDocument?: boolean; theme?: ThemeName; onThemeChange?: (next: ThemeName) => void; locale?: Locale }
export declare function Footer(props: FooterProps): React.ReactElement;

declare global {
  interface Window {
    DarKhadija: {
      Button: typeof Button; IconButton: typeof IconButton; Icon: typeof Icon; Badge: typeof Badge; Price: typeof Price; Rating: typeof Rating;
      TextField: typeof TextField; Select: typeof Select; Checkbox: typeof Checkbox; QuantityStepper: typeof QuantityStepper; SizePicker: typeof SizePicker;
      ColorSwatches: typeof ColorSwatches; Chip: typeof Chip; Tabs: typeof Tabs; Breadcrumbs: typeof Breadcrumbs; Alert: typeof Alert;
      AnnouncementBar: typeof AnnouncementBar; Header: typeof Header; ProductCard: typeof ProductCard; CartItem: typeof CartItem;
      OrderSummary: typeof OrderSummary; Footer: typeof Footer; ProductImage: (props: { src?: string; alt?: string; className?: string; children?: React.ReactNode }) => React.ReactElement;
      LocaleProvider: typeof LocaleProvider; LanguageSwitch: typeof LanguageSwitch; ThemeToggle: typeof ThemeToggle;
      useLocale: typeof useLocale; useTheme: typeof useTheme; theme: typeof theme; strings: typeof strings; applyDocumentLocale: typeof applyDocumentLocale;
    };
  }
}
