import type { InputHTMLAttributes } from "react";

export function Field({
  label,
  hint,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <input className="input" {...rest} />
      {hint ? (
        <span className="mono muted" style={{ fontSize: 11, marginTop: 4, display: "block" }}>
          {hint}
        </span>
      ) : null}
    </label>
  );
}
