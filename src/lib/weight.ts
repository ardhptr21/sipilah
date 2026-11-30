// Weights are integers in dekagrams (1 dag = 10 g = 0,01 kg). No floating-point math (PRD §7.1).

export type Dag = number;

const KG_INPUT = /^(\d{1,6})(?:[.,](\d{1,2}))?$/;

/**
 * Parse a kg string typed by a user ("12,5", "12.34", "0,01") into dekagrams.
 * Returns null for empty/invalid input or more than 2 decimals (rejected, never rounded).
 */
export function parseKg(input: string): Dag | null {
  const match = KG_INPUT.exec(input.trim());
  if (!match) return null;
  const whole = Number(match[1]);
  const frac = Number((match[2] ?? "").padEnd(2, "0"));
  return whole * 100 + frac;
}

const kgFormatter = new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 123456 → "1.234,56" */
export function formatKg(dag: Dag): string {
  return kgFormatter.format(dag / 100);
}

/** Net weight = gross − tare. Null when tare exceeds gross or values are negative. */
export function netDag(grossDag: Dag, tareDag: Dag): Dag | null {
  if (!Number.isInteger(grossDag) || !Number.isInteger(tareDag)) return null;
  if (grossDag < 0 || tareDag < 0 || tareDag > grossDag) return null;
  return grossDag - tareDag;
}
