export default function Loading() {
  return (
    <div className="stack" aria-busy="true" aria-live="polite">
      <div className="label">Loading</div>
      <div className="skeleton-line" style={{ width: "60%" }} />
      <div className="skeleton-line" style={{ width: "40%" }} />
      <div className="skeleton-line" style={{ width: "80%" }} />
      <div className="skeleton-line" style={{ width: "72%" }} />
    </div>
  );
}
