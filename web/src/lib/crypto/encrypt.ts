import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { getConfig } from "@/lib/config";

export type Sealed = { ciphertext: Buffer; iv: Buffer; tag: Buffer };

const ALGO = "aes-256-gcm";
const IV_BYTES = 12;

function keyFrom(b64: string): Buffer {
  const key = Buffer.from(b64, "base64");
  if (key.length !== 32) throw new Error("DOC_ENCRYPTION_KEY must be 32 bytes, base64 encoded");
  return key;
}

export function seal(plain: Buffer, keyB64?: string): Sealed {
  const key = keyFrom(keyB64 ?? getConfig().DOC_ENCRYPTION_KEY);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGO, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
  return { ciphertext, iv, tag: cipher.getAuthTag() };
}

export function open(sealed: Sealed, keyB64?: string): Buffer {
  const key = keyFrom(keyB64 ?? getConfig().DOC_ENCRYPTION_KEY);
  const decipher = createDecipheriv(ALGO, key, sealed.iv);
  decipher.setAuthTag(sealed.tag);
  return Buffer.concat([decipher.update(sealed.ciphertext), decipher.final()]);
}
