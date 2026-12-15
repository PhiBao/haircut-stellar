import { extractText, getDocumentProxy } from "unpdf";

export const MAX_BYTES = 10 * 1024 * 1024;
export const MAX_CHARS = 40_000;
export const MAX_DOCUMENTS = 5;

export class DocumentError extends Error {
  code: "too_large" | "not_pdf" | "empty" | "unreadable";
  constructor(code: DocumentError["code"], message: string) {
    super(message);
    this.code = code;
  }
}

export async function extractPdfText(
  buffer: Buffer,
): Promise<{ text: string; pages: number; truncated: boolean }> {
  if (buffer.length === 0) throw new DocumentError("empty", "file is empty");
  if (buffer.length > MAX_BYTES) throw new DocumentError("too_large", "file is larger than 10MB");
  if (buffer.subarray(0, 5).toString("latin1") !== "%PDF-") {
    throw new DocumentError("not_pdf", "only PDF files are accepted");
  }

  let text: string;
  let pages: number;
  try {
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    const res = await extractText(pdf, { mergePages: true });
    text = Array.isArray(res.text) ? res.text.join("\n") : res.text;
    pages = res.totalPages;
  } catch {
    throw new DocumentError("unreadable", "could not read this PDF (it may be scanned)");
  }

  const trimmed = text.trim();
  if (trimmed.length === 0) {
    throw new DocumentError("unreadable", "no selectable text found (scanned PDFs are not supported)");
  }

  const truncated = trimmed.length > MAX_CHARS;
  return { text: truncated ? trimmed.slice(0, MAX_CHARS) : trimmed, pages, truncated };
}
