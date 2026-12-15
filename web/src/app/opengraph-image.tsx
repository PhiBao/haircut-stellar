import { ImageResponse } from "next/og";

export const alt = "Haircut — the risk oracle for tokenized assets";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: "#F6F2EA",
          color: "#16130F",
          padding: "64px",
          fontFamily: "Georgia, serif",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <div style={{ fontSize: 34 }}>Haircut</div>
          <div style={{ fontFamily: "monospace", fontSize: 15, letterSpacing: 2, color: "#6B6357" }}>
            STELLAR TESTNET · RISK ORACLE
          </div>
        </div>
        <div style={{ height: 1, background: "#B9AF9C", marginTop: 20 }} />
        <div style={{ fontSize: 64, marginTop: 64, lineHeight: 1.05, maxWidth: 920 }}>
          What is it worth if you have to sell it?
        </div>
        <div
          style={{
            fontSize: 26,
            marginTop: 28,
            fontFamily: "sans-serif",
            color: "#4A443C",
            maxWidth: 920,
          }}
        >
          Liquidation-adjusted value and max LTV for tokenized assets — staked, and challengeable by
          anyone.
        </div>
        <div
          style={{
            marginTop: "auto",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
          }}
        >
          <div style={{ fontFamily: "monospace", fontSize: 18, color: "#4A443C" }}>
            $0.92 liquidation · 50% max LTV
          </div>
          <div
            style={{
              border: "3px solid #2E5E4E",
              color: "#2E5E4E",
              padding: "8px 18px",
              fontFamily: "monospace",
              fontSize: 20,
              letterSpacing: 4,
            }}
          >
            ACTIVE
          </div>
        </div>
      </div>
    ),
    size,
  );
}
