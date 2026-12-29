// Cifras de uso y coste de los accesorios, agrupadas en MariaDB.
import type { Database } from "../db/database.ts";

export interface Usage {
  salidas: number;
  distanciaMetros: number;
  tiempoActivoSegundos: number;
  costePorSalidaCentimos: number | null;
  costePorKmCentimos: number | null;
}

export const emptyUsage = (): Usage => ({
  salidas: 0,
  distanciaMetros: 0,
  tiempoActivoSegundos: 0,
  costePorSalidaCentimos: null,
  costePorKmCentimos: null,
});

/**
 * Suma las rutas del historial de la cuenta por accesorio. Los filtros de cuenta
 * y papelera son los mismos que al leer las rutas.
 */
export async function usageOf(
  db: Database,
  accountId: number,
  accessories: { id: number; precio_centimos: number }[],
): Promise<Map<number, Usage>> {
  const prices = new Map(accessories.map((item) => [item.id, item.precio_centimos]));
  const usages = new Map<number, Usage>(
    accessories.map((item) => [item.id, emptyUsage()]),
  );
  if (!accessories.length) return usages;

  const rows = await db
    .selectFrom("rutas_accesorios")
    .innerJoin("rutas", "rutas.id", "rutas_accesorios.ruta_id")
    .innerJoin("accesorios", "accesorios.id", "rutas_accesorios.accesorio_id")
    .select((eb) => [
      "rutas_accesorios.accesorio_id",
      eb.fn.countAll().as("salidas"),
      eb.fn.sum("rutas.distancia").as("distancia"),
      eb.fn.sum("rutas.tiempo_activo_ms").as("tiempo"),
    ])
    .where("rutas.cuenta_id", "=", accountId)
    .where("accesorios.cuenta_id", "=", accountId)
    .where("rutas.eliminada_en", "is", null)
    .groupBy("rutas_accesorios.accesorio_id")
    .execute();

  for (const row of rows) {
    const price = prices.get(row.accesorio_id);
    if (price === undefined) continue;
    // Las sumas de enteros llegan como texto.
    const salidas = Number(row.salidas);
    const distancia = Number(row.distancia ?? 0);
    const tiempoMs = Number(row.tiempo ?? 0);
    usages.set(row.accesorio_id, {
      salidas,
      distanciaMetros: distancia,
      tiempoActivoSegundos: tiempoMs / 1000,
      costePorSalidaCentimos: salidas > 0 ? price / salidas : null,
      costePorKmCentimos: distancia > 0 ? price / (distancia / 1000) : null,
    });
  }
  return usages;
}
