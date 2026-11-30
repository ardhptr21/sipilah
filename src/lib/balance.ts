// Mass balance (PRD §7.4). All values are integer dekagrams, so the arithmetic is
// exact: no float rounding, the result is correct to 0,01 kg by construction.
//
//   Selisih = StokAwal + Masuk − ProdukKeluar − ResiduKeluar − Susut − StokAkhir

export type BalanceTerms = {
  stokAwal: number;
  masuk: number;
  produkKeluar: number;
  residuKeluar: number;
  susut: number;
  stokAkhir: number;
};

export function selisih(t: BalanceTerms): number {
  for (const [k, v] of Object.entries(t)) {
    if (!Number.isInteger(v)) throw new Error(`${k} must be integer dag`);
  }
  return (
    t.stokAwal +
    t.masuk -
    t.produkKeluar -
    t.residuKeluar -
    t.susut -
    t.stokAkhir
  );
}

/** Book (expected) closing stock: what the records say should be left. */
export function bookClosing(t: Omit<BalanceTerms, "stokAkhir">): number {
  return t.stokAwal + t.masuk - t.produkKeluar - t.residuKeluar - t.susut;
}

/** Residue ratio (S5): residue shipped ÷ received; null ("—") when nothing was received. */
export function residueRatio(
  residuKeluar: number,
  masuk: number,
): number | null {
  if (masuk <= 0) return null;
  return residuKeluar / masuk;
}

export function formatPercent(ratio: number | null): string {
  if (ratio === null) return "—";
  return `${(ratio * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;
}
