// Genera apps/api/src/accounts/common-passwords.ts con las contraseñas más
// comunes de SecLists. Se ejecuta a mano, no en la CI:
//   node scripts/common-passwords.ts
import { writeFileSync } from "node:fs";

const COMMIT = "7b31b9561a0865b7a6c815c095e98d9db70c274e";
const REPOSITORY = "https://raw.githubusercontent.com/danielmiessler/SecLists";
const LIST = "Passwords/Common-Credentials/xato-net-10-million-passwords-1000000.txt";
const MIN_LENGTH = 12;
const MAX_ENTRIES = 10_000;

async function download(path: string): Promise<string> {
  const response = await fetch(`${REPOSITORY}/${COMMIT}/${path}`);
  if (!response.ok) throw new Error(`No se pudo descargar ${path}: ${response.status}`);
  return response.text();
}

const license = await download("LICENSE");
const entries = new Set<string>();
// La lista viene ordenada de la más usada a la menos usada.
for (const line of (await download(LIST)).split("\n")) {
  const password = line.replace(/\r$/, "").normalize("NFC").toLowerCase();
  if ([...password].length >= MIN_LENGTH && !/\p{Cc}/u.test(password)) entries.add(password);
  if (entries.size === MAX_ENTRIES) break;
}

const header = [
  "// Generado por scripts/common-passwords.ts: no editar.",
  `// Origen: SecLists, ${LIST}`,
  `// Commit: ${COMMIT}`,
  "//",
  ...license.trim().split("\n").map((line) => `// ${line}`.trimEnd()),
].join("\n");

const lines = [...entries].map((entry) => `  ${JSON.stringify(entry)},`).join("\n");
writeFileSync(
  new URL("../apps/api/src/accounts/common-passwords.ts", import.meta.url),
  `${header}\n\nexport const COMMON_PASSWORDS: ReadonlySet<string> = new Set([\n${lines}\n]);\n`,
);
console.log(`${entries.size} contraseñas.`);
