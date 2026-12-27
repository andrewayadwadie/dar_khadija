/**
 * For the page that stands in the place of the whole document, where no messages arrive. The same as in
 * packages/i18n (a test compares them), and here again because every page loads them.
 */
export const errorWords = {
  ar: {
    title: "حدث خطأ غير متوقع",
    text: "لم يُحفظ ما كُتب في هذه الصفحة، وما حُفظ من قبل لم يتغير. إذا تكرر الخطأ، أبلغي المسؤول عن الموقع بوقته",
    retry: "إعادة المحاولة",
    home: "الرجوع للوحة التحكم",
  },
  en: {
    title: "Something went wrong",
    text: "What was typed on this page was not saved; what was saved before has not changed. If it happens again, tell whoever looks after the website the time",
    retry: "Try again",
    home: "Back to the dashboard",
  },
};
