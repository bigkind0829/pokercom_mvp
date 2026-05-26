import { memo } from "react";

type ChipStackProps = {
  amount: number;
  size?: "sm" | "md" | "lg";
  label?: string;
};

const SIZE = {
  sm: { stack: 28, font: 10, pad: "2px 7px" },
  md: { stack: 36, font: 12, pad: "4px 10px" },
  lg: { stack: 44, font: 14, pad: "6px 14px" },
} as const;

function ChipStackComponent({ amount, size = "md", label }: ChipStackProps) {
  if (amount <= 0) return null;

  const s = SIZE[size];

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
      <div style={{ position: "relative", width: s.stack, height: s.stack }}>
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              left: i * 2,
              top: -i * 3,
              width: s.stack - 4,
              height: s.stack - 4,
              borderRadius: "50%",
              background:
                i === 2
                  ? "linear-gradient(145deg, #fde047, #ca8a04)"
                  : "linear-gradient(145deg, #fbbf24, #b45309)",
              border: "2px solid #fef08a",
              boxShadow: "0 2px 6px rgba(0,0,0,0.45)",
            }}
          />
        ))}
      </div>
      <div
        style={{
          fontSize: s.font,
          fontWeight: 800,
          color: "#fef08a",
          background: "rgba(0,0,0,0.72)",
          border: "1px solid rgba(251,191,36,0.45)",
          borderRadius: 999,
          padding: s.pad,
          whiteSpace: "nowrap",
          textShadow: "0 1px 2px rgba(0,0,0,0.8)",
        }}
      >
        {amount.toLocaleString()}
      </div>
      {label && (
        <div style={{ fontSize: 9, color: "#94a3b8", fontWeight: 700, letterSpacing: 1 }}>
          {label}
        </div>
      )}
    </div>
  );
}

export const ChipStack = memo(ChipStackComponent);
