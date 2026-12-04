import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ALLERGEN_NAMES_MS, allergenName } from "../src/allergenNames";

/**
 * The allergen-name map is shared: server/src/allergenNames.ts and
 * client/src/allergenNames.ts must stay byte-identical so both halves
 * of the app show the same BM names.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const serverCopy = path.resolve(here, "../src/allergenNames.ts");
// server/test -> server -> repo root -> client
const clientCopy = path.resolve(here, "../../client/src/allergenNames.ts");

describe("shared allergen-name map", () => {
  it("server and client copies are identical", () => {
    const server = readFileSync(serverCopy, "utf8");
    const client = readFileSync(clientCopy, "utf8");
    expect(client).toBe(server);
  });

  it("covers every allergen key with natural BM", () => {
    const expected: Record<string, string> = {
      wheat: "gandum",
      gluten: "gluten",
      milk: "susu",
      egg: "telur",
      soy: "soya",
      peanut: "kacang tanah",
      tree_nuts: "kacang pokok",
      fish: "ikan",
      shellfish: "kerang-kerangan",
      sesame: "bijan",
      sulfites: "sulfit",
    };
    expect(ALLERGEN_NAMES_MS).toEqual(expected);
  });

  it("allergenName translates in ms and prettifies in en", () => {
    expect(allergenName("wheat", "ms")).toBe("gandum");
    expect(allergenName("tree_nuts", "ms")).toBe("kacang pokok");
    expect(allergenName("tree_nuts", "en")).toBe("tree nuts");
    expect(allergenName("wheat", "en")).toBe("wheat");
  });

  it("unknown keys pass through", () => {
    expect(allergenName("mystery", "ms")).toBe("mystery");
  });
});
