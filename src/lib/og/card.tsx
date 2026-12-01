import { ImageResponse } from "next/og";
import { LOGO_SVG } from "@/lib/brand/logo-svg";

// Open Graph card for shared links (PRD FK11). Drawn in code from text and solid
// colour blocks in the app's Neo Brutalism style, with the SiPilah logo.

export const OG_SIZE = { width: 1200, height: 630 };

const LOGO_SRC = `data:image/svg+xml;base64,${Buffer.from(LOGO_SVG).toString("base64")}`;

export function ogCard({
  title,
  subtitle,
  color = "#22c55e",
}: {
  title: string;
  subtitle: string;
  color?: string;
}) {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        background: "#fffbeb",
        padding: 56,
      }}
    >
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          border: "8px solid #0b0b0b",
          boxShadow: "16px 16px 0 #0b0b0b",
          background: color,
          padding: 56,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          {/* biome-ignore lint/performance/noImgElement: next/og renders plain <img> only */}
          <img src={LOGO_SRC} width={84} height={84} alt="" />
          <div style={{ fontSize: 40, fontWeight: 700, color: "#0b0b0b" }}>
            SiPilah 3R
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div
            style={{
              fontSize: 84,
              fontWeight: 800,
              color: "#0b0b0b",
              lineHeight: 1,
            }}
          >
            {title}
          </div>
          <div style={{ fontSize: 36, color: "#0b0b0b" }}>{subtitle}</div>
        </div>
      </div>
    </div>,
    OG_SIZE,
  );
}
