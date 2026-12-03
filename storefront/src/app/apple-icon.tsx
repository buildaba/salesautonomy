import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

const FONT_PATH = path.join(
  process.cwd(),
  "src",
  "assets",
  "og-fonts",
  "Newsreader-Display-Medium.ttf"
);

export default async function AppleIcon() {
  const newsreaderDisplay = await readFile(FONT_PATH);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          backgroundColor: "#141413",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#faf9f5",
          fontFamily: "Newsreader",
          fontWeight: 500,
          fontSize: "106px",
          letterSpacing: "-0.04em",
          paddingBottom: "8px",
        }}
      >
        sa
      </div>
    ),
    {
      ...size,
      fonts: [
        {
          name: "Newsreader",
          data: newsreaderDisplay,
          style: "normal",
          weight: 500,
        },
      ],
    }
  );
}
