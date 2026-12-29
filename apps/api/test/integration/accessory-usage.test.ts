import { performance } from "node:perf_hooks";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { jsonFile, line, type FakePoint } from "../fixtures/tracks.ts";
import { type AccessoriesContext, accessoriesContext } from "./accessories.helpers.ts";

let c: AccessoriesContext;

beforeAll(async () => {
  c = await accessoriesContext();
});
afterAll(() => c.t.close());
beforeEach(() => c.reset());

async function link(routeIds: number[], accessoryIds: number[], automatico = false) {
  const rows = routeIds.flatMap((ruta_id) =>
    accessoryIds.map((accesorio_id) => ({ ruta_id, accesorio_id, automatico })),
  );
  for (let offset = 0; offset < rows.length; offset += 1000) {
    await c.t.db
      .insertInto("rutas_accesorios")
      .values(rows.slice(offset, offset + 1000))
      .execute();
  }
}

const date = (iso: string) => new Date(iso);

describe("Cifras de uso", () => {
  it("Dos rutas el mismo día: 3 salidas, 20 km y la suma de tiempos", async () => {
    const accessory = await c.createOk({ modelo: "Zapatillas" });
    const ids = await c.seedRoutes(2, {
      inicio: () => date("2026-05-01T10:00:00.000Z"),
      distancia: 5000,
    });
    ids.push(...(await c.seedRoutes(1, { inicio: () => date("2026-05-02T10:00:00.000Z"), distancia: 10_000 })));
    await link(ids, [accessory.id]);

    const usage = (await c.get(accessory.id)).body.uso;

    expect(usage).toMatchObject({
      salidas: 3,
      distanciaMetros: 20_000,
      tiempoActivoSegundos: 3,
    });
  });

  it("Uso y papelera: deja de contar al enviarla a la papelera y vuelve al restaurarla", async () => {
    const accessory = await c.createOk({ modelo: "Zapatillas" });
    const route = await c.route();
    await c.link(route, [accessory.id]);
    expect((await c.get(accessory.id)).body.uso.salidas).toBe(1);

    await c.trash([route]).expect(204);

    expect((await c.get(accessory.id)).body.uso).toMatchObject({
      salidas: 0,
      distanciaMetros: 0,
      tiempoActivoSegundos: 0,
      costePorSalidaCentimos: null,
      costePorKmCentimos: null,
    });

    await c.restore([route]).expect(204);

    expect((await c.get(accessory.id)).body.uso.salidas).toBe(1);
    expect((await c.get(accessory.id)).body.uso.distanciaMetros).toBeGreaterThan(0);
  });

  it("Corregir la actividad de una ruta con uso: conserva el accesorio y usa la distancia nueva", async () => {
    const accessory = await c.createOk({ modelo: "Zapatillas", precioCentimos: 10000 });
    const mixed = (): FakePoint[] => {
      const points: FakePoint[] = [];
      let north = 0;
      for (let i = 0; i <= 600; i++) {
        north += i === 0 ? 0 : i <= 300 ? 1.5 : 20 / 3.6;
        points.push({ at: i, north, alt: 500 + i / 10 });
      }
      return points;
    };
    const route = await c.route({ actividad: "caminar" }, { points: mixed() });
    await c.link(route, [accessory.id]);
    const before = (await c.get(accessory.id)).body.uso;

    await c
      .call("patch", `/rutas/${route}`)
      .send({ actividad: "bicicleta" })
      .expect(200);

    const after = (await c.get(accessory.id)).body;
    expect(after.uso.salidas).toBe(1);
    expect(after.uso.distanciaMetros).toBe((await c.row(route))!.distancia);
    expect(after.uso.distanciaMetros).toBeGreaterThan(before.distanciaMetros);
    expect(after.uso.costePorKmCentimos).toBeCloseTo(
      10000 / (after.uso.distanciaMetros / 1000),
    );

    // Reemplazar la ruta también actualiza la distancia de su uso.
    const row = (await c.row(route))!;
    const longer = line(600, 4, 1, 0);
    await c.results(jsonFile(longer, { id: row.app_id, actividad: "bicicleta" }), {
      replace: route,
    });
    const replaced = (await c.get(accessory.id)).body;
    expect(replaced.uso.salidas).toBe(1);
    expect(replaced.uso.distanciaMetros).toBe((await c.row(route))!.distancia);
    expect(replaced.uso.distanciaMetros).toBeGreaterThan(after.uso.distanciaMetros);
  });
});

describe("Coste de uso", () => {
  it("Coste por salida y por kilómetro: 120 € con 40 salidas y 480 km son 3 € y 0,25 €", async () => {
    const accessory = await c.createOk({ modelo: "Zapatillas", precioCentimos: 12000 });
    const ids = await c.seedRoutes(40, {
      inicio: () => date("2026-05-01T10:00:00.000Z"),
      distancia: 12_000,
    });
    await link(ids, [accessory.id]);

    const usage = (await c.get(accessory.id)).body.uso;

    expect(usage).toMatchObject({
      salidas: 40,
      distanciaMetros: 480_000,
      costePorSalidaCentimos: 300,
      costePorKmCentimos: 25,
    });
  });

  it("Accesorio sin uso: cifras a 0 y costes sin valor", async () => {
    const accessory = await c.createOk({ modelo: "Zapatillas", precioCentimos: 12000 });

    expect(accessory.uso).toEqual({
      salidas: 0,
      distanciaMetros: 0,
      tiempoActivoSegundos: 0,
      costePorSalidaCentimos: null,
      costePorKmCentimos: null,
    });
  });

  it("Rutas sin distancia: tiene coste por salida y no tiene coste por kilómetro", async () => {
    const accessory = await c.createOk({ modelo: "Zapatillas", precioCentimos: 12000 });
    const ids = await c.seedRoutes(2, {
      inicio: () => date("2026-05-01T10:00:00.000Z"),
      distancia: 0,
    });
    await link(ids, [accessory.id]);

    const usage = (await c.get(accessory.id)).body.uso;

    expect(usage).toMatchObject({
      salidas: 2,
      distanciaMetros: 0,
      costePorSalidaCentimos: 6000,
      costePorKmCentimos: null,
    });
  });
});

describe("Cifras con muchas rutas", () => {
  it(
    "Historial grande con accesorios: 10.000 rutas y tres accesorios responden en menos de 1 segundo",
    async () => {
      const accessories = await Promise.all([
        c.createOk({ modelo: "Zapatillas", precioCentimos: 12000 }),
        c.createOk({ modelo: "Bastones", precioCentimos: 6000 }),
        c.createOk({ modelo: "Reloj", precioCentimos: 30000 }),
      ]);
      const ids = await c.seedRoutes(10_000, {
        inicio: () => date("2026-05-01T10:00:00.000Z"),
        distancia: 1000,
      });
      await link(ids, accessories.map((item) => item.id));

      const started = performance.now();
      const res = await c.accessory("get", "").expect(200);
      const elapsed = performance.now() - started;

      expect(res.body.accesorios).toHaveLength(3);
      for (const item of res.body.accesorios as { uso: Record<string, number> }[]) {
        expect(item.uso).toMatchObject({
          salidas: 10_000,
          distanciaMetros: 10_000_000,
          tiempoActivoSegundos: 10_000,
        });
      }
      expect(elapsed).toBeLessThan(1000);
    },
    30_000,
  );
});
