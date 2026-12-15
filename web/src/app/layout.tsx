import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Newsreader } from "next/font/google";
import "./globals.css";
import { Nav } from "@/components/nav";
import { StatusBar } from "@/components/status-bar";
import { getConfig, isDemoMode } from "@/lib/config";

const serif = Newsreader({
  subsets: ["latin"],
  weight: ["400", "500"],
  style: ["normal", "italic"],
  variable: "--font-newsreader",
  display: "swap",
});

const sans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-sans",
  display: "swap",
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: "Haircut — the risk oracle for tokenized assets",
  description:
    "We tell you what a tokenized asset is really worth when you have to sell it — and we stake money on the answer.",
  openGraph: {
    title: "Haircut — the risk oracle for tokenized assets",
    description:
      "Liquidation-adjusted value and max LTV for tokenized assets, staked and challengeable.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Haircut — the risk oracle for tokenized assets",
    description:
      "Liquidation-adjusted value and max LTV for tokenized assets, staked and challengeable.",
  },
};

function shortId(id: string) {
  if (!id) return "NOT SET";
  return `${id.slice(0, 6)}…${id.slice(-4)}`;
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const config = getConfig();
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable} ${mono.variable}`}>
      <body>
        <div className="shell">
          <Nav />
          <div className="double-rule" />
          <StatusBar
            network={config.STELLAR_NETWORK}
            registry={shortId(config.REGISTRY_CONTRACT_ID)}
            demoMode={isDemoMode()}
          />
        </div>
        <main className="shell page">{children}</main>
        <footer className="shell" style={{ paddingBottom: 48 }}>
          <div className="rule" style={{ marginBottom: 16 }} />
          <div className="statusbar" style={{ paddingBottom: 40 }}>
            <span>
              CONTRACT <b>{shortId(config.REGISTRY_CONTRACT_ID)}</b>
            </span>
            <span>
              POOL <b>{shortId(config.POOL_CONTRACT_ID)}</b>
            </span>
            <span>STELLAR HACKS: FULL ORBIT · 2026</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
