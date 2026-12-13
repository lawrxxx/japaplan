import { ImageResponse } from "next/og";

export const alt = "JapaPlan: your move abroad starts with a plan";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          background: "linear-gradient(135deg, #0b1f2a 0%, #112a38 55%, #1b3b4d 100%)",
          color: "#faf8f4",
          fontFamily: "Georgia, serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 14,
              background: "#faf8f4",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#0b1f2a",
              fontSize: 30,
              fontWeight: 700,
            }}
          >
            J
          </div>
          <div style={{ display: "flex", fontSize: 40, fontWeight: 700 }}>
            Japa<span style={{ color: "#a5dcc3" }}>Plan</span>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div style={{ fontSize: 24, letterSpacing: 4, color: "#eec2aa", textTransform: "uppercase" }}>
            Canada · UK · Australia · New Zealand · Germany
          </div>
          <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.05, maxWidth: 900 }}>
            Your move abroad starts with a plan.
          </div>
          <div style={{ fontSize: 30, color: "#d1ede0" }}>Free migration report · Visa routes · Costs in naira</div>
        </div>
      </div>
    ),
    size,
  );
}
