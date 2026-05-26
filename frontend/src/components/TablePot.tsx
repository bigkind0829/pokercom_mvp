import { memo } from "react";
import { ChipStack } from "./ChipStack";

type TablePotProps = {
  pot: number;
  blinds?: { sb: number; bb: number } | null;
};

function TablePotComponent({ pot, blinds }: TablePotProps) {
  return (
    <div style={{ textAlign: "center" }}>
      {blinds && (
        <div
          style={{
            fontSize: 10,
            color: "#94a3b8",
            marginBottom: 8,
            fontWeight: 600,
          }}
        >
          Blinds {blinds.sb}/{blinds.bb}
        </div>
      )}
      <ChipStack amount={pot} size="lg" label="TOTAL POT" />
    </div>
  );
}

export const TablePot = memo(TablePotComponent);
