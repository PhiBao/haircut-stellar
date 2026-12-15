"use client";

import { useEffect } from "react";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="stack" style={{ maxWidth: 680 }}>
      <div className="label">Error</div>
      <h1 className="display">This page could not be read</h1>
      <div className="callout">
        The registry or the database did not answer. Nothing was changed on-chain. Try again, or
        check the status bar for the network and contract.
      </div>
      <div>
        <button className="btn" onClick={reset}>
          Try again
        </button>
      </div>
    </div>
  );
}
