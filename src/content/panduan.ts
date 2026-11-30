// Panduan pilah (PRD FK11). DRAFT content: the team reviews and adjusts it to the
// pilot site's real rules before launch. Kept as plain data so non-developers can
// edit it: change the text, keep the structure.

export type GuideEntry = {
  slug: string;
  title: string;
  /** Matches the category colour token used in the app (bg-cat-*). */
  colorToken: string;
  summary: string;
  masuk: string[];
  jangan: string[];
  tips: string[];
};

export const GUIDE: GuideEntry[] = [
  {
    slug: "organik",
    title: "Organik",
    colorToken: "cat-organik",
    summary: "Sisa makhluk hidup yang bisa membusuk dan diolah jadi kompos.",
    masuk: [
      "Sisa makanan dan sayur",
      "Kulit buah",
      "Daun, ranting kecil, rumput",
      "Ampas kopi dan teh",
    ],
    jangan: [
      "Popok dan pembalut (masuk residu)",
      "Tulang besar dan cangkang keras dalam jumlah banyak",
      "Kantong plastik pembungkusnya",
    ],
    tips: [
      "Tiriskan air sisa makanan sebelum dibuang.",
      "Pisahkan dari plastik sejak di dapur supaya kompos tidak tercampur.",
    ],
  },
  {
    slug: "plastik",
    title: "Plastik",
    colorToken: "cat-plastik",
    summary: "Kemasan plastik yang bisa dicacah dan dijual ke pengepul.",
    masuk: [
      "Botol minum (PET)",
      "Gelas plastik air mineral",
      "Jeriken dan wadah sabun",
      "Kantong plastik yang bersih dan kering",
    ],
    jangan: [
      "Plastik berminyak atau berisi sisa makanan",
      "Styrofoam (masuk residu)",
      "Sachet berlapis aluminium (masuk residu)",
    ],
    tips: [
      "Bilas sebentar dan keringkan.",
      "Pipihkan botol supaya hemat tempat.",
    ],
  },
  {
    slug: "kertas",
    title: "Kertas & kardus",
    colorToken: "cat-kertas",
    summary: "Kertas dan kardus kering yang bisa didaur ulang.",
    masuk: [
      "Kardus bekas",
      "Koran dan majalah",
      "Kertas HVS dan buku tulis bekas",
    ],
    jangan: [
      "Kertas basah atau berminyak (mis. bungkus gorengan)",
      "Tisu bekas pakai (masuk residu)",
      "Kertas berlapis plastik (gelas kertas)",
    ],
    tips: ["Lipat kardus agar rata.", "Simpan di tempat kering."],
  },
  {
    slug: "logam",
    title: "Logam",
    colorToken: "cat-logam",
    summary: "Kaleng dan barang logam kecil.",
    masuk: [
      "Kaleng minuman dan makanan",
      "Tutup botol logam",
      "Peralatan logam kecil yang rusak",
    ],
    jangan: ["Kaleng cat atau semprotan serangga (masuk B3)"],
    tips: ["Bilas kaleng makanan.", "Hati-hati tepi kaleng yang tajam."],
  },
  {
    slug: "kaca",
    title: "Kaca",
    colorToken: "cat-kaca",
    summary: "Botol dan wadah kaca.",
    masuk: ["Botol sirup, kecap, minuman", "Toples kaca"],
    jangan: [
      "Lampu dan termometer (masuk B3)",
      "Cermin dan kaca jendela pecah dalam jumlah besar",
    ],
    tips: ["Bungkus kaca pecah dengan kertas tebal dan beri tanda."],
  },
  {
    slug: "residu",
    title: "Residu",
    colorToken: "cat-residu",
    summary:
      "Sampah yang tidak bisa diolah di TPS 3R dan harus ke TPA. Semakin sedikit, semakin baik.",
    masuk: [
      "Popok dan pembalut",
      "Tisu bekas",
      "Styrofoam",
      "Sachet dan bungkus mi instan",
    ],
    jangan: [
      "Sampah organik dan plastik bersih yang sebenarnya masih bisa diolah",
    ],
    tips: ["Kurangi pemakaian barang sekali pakai untuk menekan residu."],
  },
  {
    slug: "b3",
    title: "B3 rumah tangga",
    colorToken: "cat-b3",
    summary: "Bahan berbahaya dan beracun. Dipisah dan diserahkan terpisah.",
    masuk: [
      "Baterai",
      "Lampu bekas",
      "Kaleng semprotan",
      "Obat kedaluwarsa",
      "Wadah cairan kimia pembersih",
    ],
    jangan: ["Jangan dicampur dengan sampah lain", "Jangan dibakar"],
    tips: ["Simpan di wadah tertutup dan serahkan langsung ke petugas."],
  },
];

export function guideBySlug(slug: string) {
  return GUIDE.find((g) => g.slug === slug) ?? null;
}
