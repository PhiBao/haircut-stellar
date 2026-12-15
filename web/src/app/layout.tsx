import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Haircut — the risk oracle for tokenized assets",
  description:
    "We tell you what a tokenized asset is really worth when you have to sell it — and we stake money on the answer.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
