export const MIN_PASSWORD = 10;

const LONG_PASSWORD = 14;
const kinds = [/\p{Ll}|\p{Lo}/u, /\p{Lu}/u, /\p{N}/u, /[^\p{L}\p{N}]/u];

/** From 0 (nothing typed) to 4. Only a hint: the API decides what it accepts. */
export function passwordStrength(password: string) {
  if (!password) return 0;
  if (password.length < MIN_PASSWORD) return 1;
  const mixed = kinds.filter((kind) => kind.test(password)).length >= 3;
  return 2 + Number(mixed) + Number(password.length >= LONG_PASSWORD);
}

/** Without letters and digits that look alike. */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

/** Easy to read out on the phone: "Dk-7vQ29-mLp4". */
export function createTemporaryPassword() {
  return `Dk-${randomText(5)}-${randomText(5)}`;
}

function randomText(length: number) {
  // Numbers above the last full round are skipped, or the first letters would come up more often.
  const limit = 256 - (256 % ALPHABET.length);
  let text = "";
  while (text.length < length) {
    const [number = 0] = crypto.getRandomValues(new Uint8Array(1));
    if (number < limit) text += ALPHABET[number % ALPHABET.length];
  }
  return text;
}
