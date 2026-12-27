// Búsqueda en el nombre y las notas, sin distinguir mayúsculas ni acentos.
import { sql, type RawBuilder, type SqlBool } from "kysely";

export const MAX_SEARCH_LENGTH = 200;

export const words = (text: string) => text.normalize("NFC").split(/\s+/).filter(Boolean);

/** `%` y `_` se buscan tal cual. */
export const likePattern = (word: string) => `%${word.replace(/[\\%_]/g, "\\$&")}%`;

/** Una condición por palabra: deben cumplirse todas, cada una en cualquier campo. */
export const searchConditions = (text: string): RawBuilder<SqlBool>[] =>
  words(text).map((word) => {
    const pattern = likePattern(word);
    return sql<SqlBool>`(rutas.nombre collate utf8mb4_uca1400_ai_ci like ${pattern}
      or rutas.notas collate utf8mb4_uca1400_ai_ci like ${pattern})`;
  });
