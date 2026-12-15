/** Words built into the components. Page text lives in packages/i18n. */
const ar = {
  brandName: "دار خديجة",
  slogan: "أناقة مُفصلة لكِ",
  announcement: "إعلان",
  menu: "القائمة",
  search: "بحث",
  searchPlaceholder: "ابحثي عن فستان أو عباية أو شنطة",
  account: "حسابي",
  wishlist: "المفضلة",
  bag: "الحقيبة",
  close: "إغلاق",
  mainNav: "الأقسام",
  themeToDark: "التبديل إلى الوضع الداكن",
  themeToLight: "التبديل إلى الوضع الفاتح",
  language: "اللغة",
  otherLanguage: "English",
  otherLanguageShort: "EN",
};

export type StringKey = keyof typeof ar;

const en: Record<StringKey, string> = {
  brandName: "Dar Khadija",
  slogan: "Elegance tailored for you",
  announcement: "Announcement",
  menu: "Menu",
  search: "Search",
  searchPlaceholder: "Search dresses, abayas or bags",
  account: "Account",
  wishlist: "Wishlist",
  bag: "Bag",
  close: "Close",
  mainNav: "Main",
  themeToDark: "Switch to dark mode",
  themeToLight: "Switch to light mode",
  language: "Language",
  otherLanguage: "العربية",
  otherLanguageShort: "ع",
};

export const strings = { ar, en };
