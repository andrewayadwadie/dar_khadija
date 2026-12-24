/** Latin digits and a dot, without spaces or thousands separators: how a typed number is read. */
export const latin = (typed: string) =>
  typed
    .trim()
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
    .replace(/[٫,]/g, (mark) => (mark === "٫" ? "." : ""))
    .replace(/[\s٬]/g, "");
