import localFont from "next/font/local";

const lemonada = localFont({
  src: "../brand/Lemonada-Variable.woff2",
  weight: "300 700",
  display: "swap",
  variable: "--font-lemonada",
});

const rubik = localFont({
  src: "../brand/Rubik-Variable.woff2",
  weight: "300 900",
  display: "swap",
  variable: "--font-rubik",
});

/** Put on <html>. styles.css points --font-display and --font-sans at these. */
export const fontVariables = `${lemonada.variable} ${rubik.variable}`;
