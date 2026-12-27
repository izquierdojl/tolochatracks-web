import { readFileSync } from "node:fs";

// `../package.json` existe tanto junto a `src/` como junto a `dist/`.
const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
  version: string;
};

export const VERSION = pkg.version;
