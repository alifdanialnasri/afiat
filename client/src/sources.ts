/**
 * Trusted sources the ingredient explanations were written from (in our own
 * words, nothing copied). Mirrors docs/sources.md. The app never fetches
 * these sites; they are plain links the person can open.
 */
export type SourceGroup = {
  key: "health" | "skin" | "conditions" | "food" | "nutrition" | "research";
  items: { name: string; url: string }[];
};

export const SOURCE_GROUPS: SourceGroup[] = [
  {
    key: "health",
    items: [
      { name: "MedlinePlus", url: "https://medlineplus.gov/" },
      { name: "NHS conditions", url: "https://www.nhs.uk/conditions/" },
      { name: "Mayo Clinic", url: "https://www.mayoclinic.org/" },
      { name: "WHO", url: "https://www.who.int/" },
      { name: "CDC", url: "https://www.cdc.gov/" },
    ],
  },
  {
    key: "skin",
    items: [
      {
        name: "EU CosIng",
        url: "https://single-market-economy.ec.europa.eu/sectors/cosmetics/cosmetic-ingredient-database_en",
      },
      { name: "Cosmetic Ingredient Review", url: "https://www.cir-safety.org/" },
      { name: "PubChem", url: "https://pubchem.ncbi.nlm.nih.gov/" },
    ],
  },
  {
    key: "conditions",
    items: [
      { name: "DermNet", url: "https://dermnetnz.org/" },
      { name: "American Academy of Dermatology", url: "https://www.aad.org/" },
      { name: "National Eczema Association", url: "https://nationaleczema.org/" },
    ],
  },
  {
    key: "food",
    items: [
      { name: "EFSA", url: "https://www.efsa.europa.eu/" },
      { name: "US FDA", url: "https://www.fda.gov/" },
      { name: "Open Food Facts", url: "https://world.openfoodfacts.org/" },
    ],
  },
  {
    key: "nutrition",
    items: [{ name: "NIH Office of Dietary Supplements", url: "https://ods.od.nih.gov/" }],
  },
  {
    key: "research",
    items: [
      { name: "PubMed", url: "https://pubmed.ncbi.nlm.nih.gov/" },
      { name: "Cochrane Library", url: "https://www.cochranelibrary.com/" },
      { name: "NPRA Malaysia", url: "https://www.npra.gov.my/" },
    ],
  },
];

const HOST_NAMES: Record<string, string> = {
  "pubchem.ncbi.nlm.nih.gov": "PubChem",
  "world.openfoodfacts.org": "Open Food Facts",
  "medlineplus.gov": "MedlinePlus",
  "www.cir-safety.org": "Cosmetic Ingredient Review",
  "dermnetnz.org": "DermNet",
};

/** Readable label for a source link (falls back to the host name). */
export function sourceLabel(url: string): string {
  try {
    const host = new URL(url).hostname;
    return HOST_NAMES[host] ?? host.replace(/^www\./, "");
  } catch {
    return url;
  }
}
