/**
 * What she typed, as the server takes it: tabs and the like come with pasted text and become spaces, line breaks
 * stay, and nothing stands around it.
 */
export const plainText = (text: string) =>
  text.replace(/\p{Cc}/gu, (character) => (character === "\n" ? character : " ")).trim();
