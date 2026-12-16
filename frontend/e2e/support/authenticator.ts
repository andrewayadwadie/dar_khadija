import { createHmac } from "node:crypto";

const STEP = 30_000;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function bytesOf(key: string) {
  const bits = [...key].map((letter) => ALPHABET.indexOf(letter).toString(2).padStart(5, "0"));
  return Buffer.from((bits.join("").match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
}

/** The app on her phone, linked with the key that the setup page shows. */
export class Authenticator {
  private readonly key: Buffer;
  private lastStep = 0;

  constructor(shownKey: string) {
    this.key = bytesOf(shownKey.replace(/\s/g, ""));
  }

  /** A code that was not used before. The API takes the next one early, but not the one after it. */
  async nextCode() {
    const step = Math.max(Math.floor(Date.now() / STEP), this.lastStep + 1);
    const early = (step - 1) * STEP - Date.now();
    if (early > 0) await new Promise((resolve) => setTimeout(resolve, early + 500));
    this.lastStep = step;
    return this.codeAt(step);
  }

  /** Six digits that are wrong now and for the next minute. */
  wrongCode() {
    const now = Math.floor(Date.now() / STEP);
    const right = [-2, -1, 0, 1, 2, 3].map((away) => this.codeAt(now + away));
    const digits = ["0", "1", "2", "3", "4", "5", "6"].map((digit) => digit.repeat(6));
    return digits.find((code) => !right.includes(code)) ?? "";
  }

  private codeAt(step: number) {
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(step));
    const hash = createHmac("sha1", this.key).update(counter).digest();
    const start = hash.readUInt8(hash.length - 1) & 15;
    const number = (hash.readUInt32BE(start) & 0x7fffffff) % 1_000_000;
    return String(number).padStart(6, "0");
  }
}
