/**
 * Presets for the Owner's QRIS compatibility preview, NOT fee ledger writes.
 *
 * Align these labels with the server policy:
 * - overdue: Rp50,000 per started two-day block, capped at Rp250,000
 * - new damage: Rp150,000 plus overdue
 * - lost book: Rp150,000 flat, without overdue added again
 * Real member bills always come from D1 and never use these UI-only presets.
 */
export type QrisFineCategoryId="overdue"|"incident"|"damage-overdue"|"custom";
export type QrisFinePreset={
  id:string;
  category:Exclude<QrisFineCategoryId,"custom">;
  title:string;
  description:string;
  amountIdr:number;
};
export type QrisFineGroup={
  id:QrisFineCategoryId;
  title:string;
  description:string;
};

const OVERDUE_TIERS=[
  {days:"1–2",due:"1–2 hari",amountIdr:50_000},
  {days:"3–4",due:"3–4 hari",amountIdr:100_000},
  {days:"5–6",due:"5–6 hari",amountIdr:150_000},
  {days:"7–8",due:"7–8 hari",amountIdr:200_000},
  {days:"9+",due:"9 hari atau lebih (maksimum)",amountIdr:250_000}
] as const;

export const QRIS_FINE_GROUPS:readonly QrisFineGroup[]=[
  {id:"overdue",title:"Denda telat",description:"Rp50.000 tiap 2 hari; maksimal Rp250.000."},
  {id:"incident",title:"Rusak / hilang",description:"Tarif tetap Rp150.000 untuk kasus baru."},
  {id:"damage-overdue",title:"Rusak + telat",description:"Rp150.000 kerusakan ditambah denda telat."},
  {id:"custom",title:"Nominal lain",description:"Uji nominal bebas tanpa mengubah tagihan."}
];

export const QRIS_FINE_PRESETS:readonly QrisFinePreset[]=[
  {
    id:"local-2-minute",
    category:"overdue",
    title:"Uji lokal 2 menit",
    description:"Denda dummy Rp20.000 satu kali setelah jatuh tempo (hanya localhost)",
    amountIdr:20_000
  },
  ...OVERDUE_TIERS.map(tier=>({
    id:"late-"+tier.days.replace("–","-").replace("+","plus"),
    category:"overdue" as const,
    title:"Terlambat "+tier.due,
    description:"Denda keterlambatan",
    amountIdr:tier.amountIdr
  })),
  {
    id:"damaged",
    category:"incident",
    title:"Buku rusak",
    description:"Biaya kerusakan baru, belum termasuk telat",
    amountIdr:150_000
  },
  {
    id:"lost",
    category:"incident",
    title:"Buku hilang",
    description:"Kompensasi tetap, tidak ditambah telat",
    amountIdr:150_000
  },
  ...OVERDUE_TIERS.map(tier=>({
    id:"damage-late-"+tier.days.replace("–","-").replace("+","plus"),
    category:"damage-overdue" as const,
    title:"Buku rusak + telat "+tier.due,
    description:"Rp150.000 kerusakan + "+(tier.amountIdr/1000)+" ribu denda telat",
    amountIdr:150_000+tier.amountIdr
  }))
];

export function qrisFinePresetsFor(category:QrisFineCategoryId):readonly QrisFinePreset[]{
  return QRIS_FINE_PRESETS.filter(preset=>preset.category===category);
}
