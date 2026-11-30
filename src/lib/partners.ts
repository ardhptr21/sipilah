// Partner types (PRD §13 `partner`). Recipients of products (FK04) and residue (FK05).

export const PARTNER_TYPES = [
  "tpa",
  "pengangkut",
  "pengepul",
  "bank_sampah",
] as const;
export type PartnerType = (typeof PARTNER_TYPES)[number];

export const PARTNER_TYPE_LABEL: Record<PartnerType, string> = {
  tpa: "TPA",
  pengangkut: "Pengangkut",
  pengepul: "Pengepul",
  bank_sampah: "Bank sampah",
};

/** Valid destinations for a residue shipment (FK05). */
export const RESIDUE_DESTINATION_TYPES: readonly PartnerType[] = [
  "tpa",
  "pengangkut",
];

/** Valid recipients for a product distribution (FK04). */
export const PRODUCT_RECIPIENT_TYPES: readonly PartnerType[] = [
  "pengepul",
  "bank_sampah",
];
