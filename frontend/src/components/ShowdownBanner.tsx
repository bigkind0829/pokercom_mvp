import { memo } from "react";
import type { ShowdownResultPayload } from "../types/game";

type ShowdownBannerProps = {
  result: ShowdownResultPayload;
};

function ShowdownBannerComponent({ result }: ShowdownBannerProps) {
  return (
    <div
      style={{
        position: "absolute",
        left: "50%",
        top: "8%",
        transform: "translateX(-50%)",
        zIndex: 10,
        minWidth: "min(520px, 90vw)",
        background: "rgba(15,23,42,0.94)",
        border: "2px solid #fbbf24",
        borderRadius: 16,
        padding: "16px 20px",
        boxShadow:
          "0 0 32px rgba(251,191,36,0.45), 0 12px 40px rgba(0,0,0,0.55)",
        textAlign: "center",
      }}
    >
      <div
        style={{
          fontSize: 12,
          fontWeight: 700,
          color: "#fbbf24",
          letterSpacing: 2,
          marginBottom: 10,
        }}
      >
        {result.endedByFold ? "🏆 HAND WON (FOLD)" : "🏆 SHOWDOWN"}
      </div>
      {result.winners.map((w) => (
        <div key={w.seat} style={{ marginBottom: 8 }}>
          <div style={{ fontSize: 18, fontWeight: 800, color: "#fef08a" }}>
            SEAT {w.seat} wins 🪙 {w.amountWon.toLocaleString()}
          </div>
          <div style={{ fontSize: 14, color: "#86efac", marginTop: 4 }}>
            {w.handLabel}
          </div>
        </div>
      ))}
    </div>
  );
}

export const ShowdownBanner = memo(ShowdownBannerComponent);
