import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { open, seal } from "../crypto/encrypt";
import { canonicalHash, sha256Hex } from "../crypto/hash";
import { DocumentError, MAX_CHARS, extractPdfText } from "./extract";

const KEY = Buffer.alloc(32, 7).toString("base64");
const sample = readFileSync(new URL("../../fixtures/sample.pdf", import.meta.url));

describe("encryption", () => {
  it("round-trips a document", () => {
    const sealed = seal(sample, KEY);
    expect(sealed.ciphertext.equals(sample)).toBe(false);
    expect(open(sealed, KEY).equals(sample)).toBe(true);
  });

  it("rejects a tampered ciphertext", () => {
    const sealed = seal(sample, KEY);
    const tampered = { ...sealed, ciphertext: Buffer.from ? Buffer.from(sealed.ciphertext) : sealed.ciphertext };
    tampered.ciphertext[0] = tampered.ciphertext[0]! ^ 0xff;
    expect(() => open(tampered, KEY)).toThrow();
  });

  it("rejects a wrong key length", () => {
    expect(() => seal(sample, Buffer.alloc(16).toString("base64"))).toThrow(/32 bytes/);
  });
});

describe("hashing", () => {
  it("is stable across key order", () => {
    expect(canonicalHash({ a: 1, b: { c: 2, d: 3 } })).toBe(
      canonicalHash({ b: { d: 3, c: 2 }, a: 1 }),
    );
  });

  it("changes when a value changes", () => {
    expect(canonicalHash({ a: 1 })).not.toBe(canonicalHash({ a: 2 }));
  });

  it("hashes bytes", () => {
    expect(sha256Hex("abc")).toHaveLength(64);
  });
});

describe("pdf extraction", () => {
  it("extracts text from the sample prospectus", async () => {
    const res = await extractPdfText(sample);
    expect(res.text).toContain("TREASURY BILL FUND");
    expect(res.pages).toBe(1);
    expect(res.truncated).toBe(false);
  });

  it("rejects a non-pdf", async () => {
    await expect(extractPdfText(Buffer.from("hello"))).rejects.toBeInstanceOf(DocumentError);
  });

  it("rejects an empty file", async () => {
    await expect(extractPdfText(Buffer.alloc(0))).rejects.toMatchObject({ code: "empty" });
  });

  it("caps text at MAX_CHARS", async () => {
    const res = await extractPdfText(sample);
    expect(res.text.length).toBeLessThanOrEqual(MAX_CHARS);
  });
});
