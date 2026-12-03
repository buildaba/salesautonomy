import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "sales autonomy — Custom Account Databases";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          background: "#faf9f5",
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 84px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            fontSize: "34px",
            fontWeight: 500,
            color: "#141413",
            letterSpacing: "-0.03em",
            fontFamily: "Georgia, serif",
          }}
        >
          <span>sales autonomy</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "22px" }}>
          <div
            style={{
              fontSize: "66px",
              lineHeight: 1.07,
              color: "#141413",
              fontWeight: 600,
              letterSpacing: "-0.03em",
              maxWidth: "980px",
            }}
          >
            Own the custom account database other providers miss.
          </div>
          <div
            style={{
              fontSize: "28px",
              lineHeight: 1.4,
              color: "#5c5852",
              maxWidth: "900px",
            }}
          >
            Built from scratch for your market, continuously enriched, and synced weekly to your
            source of truth.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "28px",
            fontSize: "22px",
            color: "#2e6f40",
            fontWeight: 600,
          }}
        >
          <span>50 Free Sample Accounts</span>
          <span>·</span>
          <span>Live in 14 Days</span>
          <span>·</span>
          <span>No New Dashboard</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
