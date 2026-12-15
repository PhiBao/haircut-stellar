import type { ReactNode } from "react";

export type Fact = { label: string; value: ReactNode; mono?: boolean };

export function FactsTable({ facts }: { facts: Fact[] }) {
  return (
    <table className="facts">
      <tbody>
        {facts.map((f) => (
          <tr key={f.label}>
            <th scope="row">{f.label}</th>
            <td className={f.mono ? "mono" : undefined}>{f.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
