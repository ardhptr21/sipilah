import { describe, expect, test } from "bun:test";
import { bookClosing, formatPercent, residueRatio, selisih } from "./balance";
import { formatKg, parseKg } from "./weight";

// NFK02 / M02: 30 calculation scenarios, exact to 0,01 kg. Inputs are written in
// kg exactly as staff type them and go through parseKg, like the real forms.

type Row = [
  name: string,
  awal: string,
  masuk: string,
  produk: string,
  residu: string,
  susut: string,
  akhir: string,
  expected: string,
];

const SCENARIOS: Row[] = [
  [
    "PRD worked example",
    "120,00",
    "850,50",
    "210,25",
    "300,00",
    "45,00",
    "410,00",
    "5,25",
  ],
  ["closes exactly", "100", "500", "120", "200", "30", "250", "0,00"],
  ["empty facility", "0", "0", "0", "0", "0", "0", "0,00"],
  ["only intake, nothing left", "0", "75,5", "0", "0", "0", "0", "75,50"],
  ["only intake, all in stock", "0", "75,5", "0", "0", "0", "75,5", "0,00"],
  [
    "stock grew more than records (negative)",
    "10",
    "20",
    "0",
    "0",
    "0",
    "35",
    "-5,00",
  ],
  ["single dekagram difference", "100", "0,01", "0", "0", "0", "100", "0,01"],
  ["many decimals sum", "0,01", "0,02", "0,01", "0,01", "0,01", "0", "0,00"],
  [
    "large month",
    "1250,75",
    "18430,40",
    "3120,15",
    "9800,00",
    "2410,30",
    "4350,70",
    "0,00",
  ],
  [
    "large month with gap",
    "1250,75",
    "18430,40",
    "3120,15",
    "9800,00",
    "2410,30",
    "4300,70",
    "50,00",
  ],
  ["residue only outflow", "50", "400", "0", "380", "0", "70", "0,00"],
  ["product only outflow", "50", "400", "300", "0", "0", "150", "0,00"],
  ["loss only (moisture)", "300", "0", "0", "0", "160", "140", "0,00"],
  ["compost cycle PRD §9.2", "0", "300", "120", "20", "160", "0", "0,00"],
  ["stock count missed a pile", "200", "100", "50", "50", "0", "150", "50,00"],
  ["over-recorded outflow", "200", "100", "150", "100", "0", "100", "-50,00"],
  [
    "estimated round numbers",
    "500",
    "1000",
    "250",
    "500",
    "100",
    "650",
    "0,00",
  ],
  [
    "odd dekagrams",
    "33,33",
    "66,67",
    "11,11",
    "22,22",
    "0,01",
    "66,66",
    "0,00",
  ],
  ["typo-scale intake", "0", "9999,99", "0", "0", "0", "9999,99", "0,00"],
  ["zero closing, positive gap", "10", "10", "5", "5", "5", "0", "5,00"],
  ["negative large", "0", "1000", "0", "0", "0", "1500", "-500,00"],
  [
    "weekly pilot A",
    "180,40",
    "1240,85",
    "305,20",
    "610,00",
    "92,15",
    "413,90",
    "0,00",
  ],
  [
    "weekly pilot B",
    "413,90",
    "1188,10",
    "290,00",
    "575,50",
    "88,00",
    "650,00",
    "-1,50",
  ],
  [
    "weekly pilot C",
    "650,00",
    "1301,25",
    "350,25",
    "640,00",
    "101,00",
    "860,00",
    "0,00",
  ],
  [
    "weekly pilot D (holiday)",
    "860,00",
    "420,00",
    "120,00",
    "300,00",
    "30,00",
    "830,00",
    "0,00",
  ],
  ["one kilo off", "100", "100", "0", "0", "0", "199", "1,00"],
  ["one dekagram short", "100", "100", "0", "0", "0", "200,01", "-0,01"],
  [
    "dot as decimal separator",
    "120.00",
    "850.50",
    "210.25",
    "300.00",
    "45.00",
    "410.00",
    "5,25",
  ],
  ["integers only", "7", "13", "2", "3", "4", "10", "1,00"],
  ["outflows exceed everything", "25", "25", "25", "25", "25", "0", "-25,00"],
];

describe("mass balance: 30 scenarios (NFK02)", () => {
  test("there are 30 scenario rows", () => {
    expect(SCENARIOS).toHaveLength(30);
  });
  for (const [
    name,
    awal,
    masuk,
    produk,
    residu,
    susut,
    akhir,
    expected,
  ] of SCENARIOS) {
    test(name, () => {
      const kg = (s: string) => {
        const v = parseKg(s);
        if (v === null) throw new Error(`bad kg ${s}`);
        return v;
      };
      const terms = {
        stokAwal: kg(awal),
        masuk: kg(masuk),
        produkKeluar: kg(produk),
        residuKeluar: kg(residu),
        susut: kg(susut),
        stokAkhir: kg(akhir),
      };
      const result = selisih(terms);
      const sign = result < 0 ? "-" : "";
      expect(`${sign}${formatKg(Math.abs(result))}`).toBe(expected);
      expect(bookClosing(terms) - terms.stokAkhir).toBe(result);
    });
  }

  test("non-integer input is refused (no floats in the balance)", () => {
    expect(() =>
      selisih({
        stokAwal: 1.5,
        masuk: 0,
        produkKeluar: 0,
        residuKeluar: 0,
        susut: 0,
        stokAkhir: 0,
      }),
    ).toThrow();
  });
});

describe("residue ratio (S5)", () => {
  test("— when nothing was received", () => {
    expect(residueRatio(100, 0)).toBeNull();
    expect(formatPercent(null)).toBe("—");
  });
  test("percentage", () => {
    expect(formatPercent(residueRatio(30_000, 85_050))).toBe("35,3%");
  });
});
