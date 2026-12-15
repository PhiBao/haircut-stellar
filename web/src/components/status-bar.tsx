"use client";

import { useEffect, useState } from "react";

export function StatusBar({
  network,
  registry,
  demoMode,
}: {
  network: string;
  registry: string;
  demoMode: boolean;
}) {
  const [time, setTime] = useState<string>("");

  useEffect(() => {
    setTime(new Date().toISOString().slice(11, 19) + "Z");
  }, []);

  return (
    <div className="statusbar" role="status" aria-live="polite">
      <span>
        NETWORK <b>{network.toUpperCase()}</b>
      </span>
      <span>
        REGISTRY <b>{registry}</b>
      </span>
      {demoMode ? (
        <span>
          MODE <b>DEMO</b>
        </span>
      ) : null}
      <span>
        READ <b suppressHydrationWarning>{time || "—"}</b>
      </span>
    </div>
  );
}
