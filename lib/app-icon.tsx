import { ImageResponse } from "next/og";

/**
 * One gold "M" monogram on the app's own dark panel colour, rendered at
 * whatever size is asked for - avoids hand-drawing/uploading an icon file,
 * and keeps every icon size (favicon, apple-touch, PWA install icons)
 * pixel-consistent with each other since they all come from this one JSX.
 * `padded` leaves safe-zone margin for Android's maskable-icon mask.
 */
export function renderAppIcon(size: number, padded = false): ImageResponse {
  const fontSize = Math.round(size * (padded ? 0.42 : 0.62));
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#16171a",
        }}
      >
        <span
          style={{
            fontSize,
            fontWeight: 600,
            color: "#c9a24a",
            fontFamily: "Georgia, serif",
          }}
        >
          M
        </span>
      </div>
    ),
    { width: size, height: size },
  );
}
