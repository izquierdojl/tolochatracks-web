import { describe, expect, it } from "vitest";
import { compareFields, routeChanges } from "../../src/activity/changes.ts";
import { clientOf } from "../../src/activity/client.ts";
import { AttemptLimiter } from "../../src/auth/attempts.ts";
import { fileNameFromHeader } from "../../src/imports/file.ts";

const request = (headers: Record<string, string>, ip?: string) => ({
  ...(ip ? { ip } : {}),
  headers,
});

describe("Cliente de la petición", () => {
  it("Origen: TolochaTracks es app, un navegador es web y lo demás es otro", () => {
    expect(clientOf(request({ "user-agent": "TolochaTracks/0.14.0" })).origen).toBe("app");
    expect(
      clientOf(request({ "user-agent": "Mozilla/5.0 (X11; Linux x86_64) Firefox/140.0" })).origen,
    ).toBe("web");
    expect(clientOf(request({})).origen).toBe("otro");
    expect(clientOf(request({ "user-agent": "curl/8.0" })).origen).toBe("otro");
  });

  it("IP: IPv4 mapeada sobre IPv6 sin prefijo; IPv6 se conserva", () => {
    expect(clientOf(request({}, "::ffff:203.0.113.9")).ip).toBe("203.0.113.9");
    expect(clientOf(request({}, "203.0.113.9")).ip).toBe("203.0.113.9");
    expect(clientOf(request({}, "2001:db8::1")).ip).toBe("2001:db8::1");
    expect(clientOf(request({})).ip).toBeUndefined();
  });

  it("Navegador: sin caracteres de control, recortado a 300 y ausente si no hay", () => {
    expect(clientOf(request({ "user-agent": "  Mozilla/5.0\u0000\u001f\u007f  " })).navegador).toBe(
      "Mozilla/5.0",
    );
    const long = `Mozilla/${"a".repeat(400)}`;
    expect(clientOf(request({ "user-agent": long })).navegador).toHaveLength(300);
    expect(clientOf(request({})).navegador).toBeUndefined();
    expect(clientOf(request({ "user-agent": "  " })).navegador).toBeUndefined();
  });
});

describe("Cambios de una ruta", () => {
  it("Nombre, actividad y etiquetas: guarda el antes y el después", () => {
    const changes = routeChanges(
      { nombre: "Senda", actividad: "correr", etiquetas: ["Monte", "Verano"] },
      { nombre: "Subida", actividad: "caminar", etiquetas: ["Monte", "Pirineos"] },
      false,
    );

    expect(changes).toEqual([
      { campo: "nombre", antes: "Senda", despues: "Subida" },
      { campo: "actividad", antes: "correr", despues: "caminar" },
      { campo: "etiquetas", antes: ["Monte", "Verano"], despues: ["Monte", "Pirineos"] },
    ]);
  });

  it("Cambio de notas: solo indica que cambiaron y nunca contiene su texto", () => {
    const changes = routeChanges(
      { nombre: "Senda", actividad: "correr", etiquetas: [] },
      { nombre: "Senda", actividad: "correr", etiquetas: [] },
      true,
    );

    expect(changes).toEqual([{ campo: "notas" }]);
    expect(JSON.stringify(changes)).not.toMatch(/nota secreta|texto de las notas/);
  });

  it("Sin cambios: lista vacía; el orden de las etiquetas no cuenta", () => {
    expect(
      routeChanges(
        { nombre: null, actividad: "correr", etiquetas: ["A", "B"] },
        { nombre: null, actividad: "correr", etiquetas: ["B", "A"] },
        false,
      ),
    ).toEqual([]);
  });

  it("Datos de la cuenta: compara solo los campos que cambian", () => {
    expect(
      compareFields(
        { nombre: "Ana", zonaHoraria: "Europe/Madrid", vistaRutas: "lista" },
        { nombre: "Ana", zonaHoraria: "UTC", vistaRutas: "tarjetas" },
      ),
    ).toEqual([
      { campo: "zonaHoraria", antes: "Europe/Madrid", despues: "UTC" },
      { campo: "vistaRutas", antes: "lista", despues: "tarjetas" },
    ]);
  });
});

describe("Nombre del archivo importado", () => {
  it("Descodifica acentos y emojis, y recorta a 255 caracteres", () => {
    expect(fileNameFromHeader(encodeURIComponent("Peñarroya ⛰️.gpx"))).toBe("Peñarroya ⛰️.gpx");
    const long = `${"a".repeat(260)}.gpx`;
    expect(fileNameFromHeader(encodeURIComponent(long))).toHaveLength(255);
  });

  it("Sin valor, mal codificado o vacío: se ignora", () => {
    for (const value of [undefined, "", "%ZZ", "%20%20", encodeURIComponent(" \n\t ")]) {
      expect(fileNameFromHeader(value)).toBeNull();
    }
  });
});

describe("Límite de intentos alcanzado", () => {
  it("La reserva indica cuándo ha completado el límite de una clave", () => {
    const limiter = new AttemptLimiter({ now: () => new Date("2026-05-01T10:00:00Z") });
    const key = "correo:ana@example.org";
    for (let i = 1; i <= 4; i++) {
      const attempt = limiter.reserve([{ key, limit: 5 }]);
      expect(attempt.allowed && attempt.reached(key)).toBe(false);
    }
    const fifth = limiter.reserve([{ key, limit: 5 }]);
    expect(fifth.allowed && fifth.reached(key)).toBe(true);
    // Otra clave no ha llegado a su límite.
    if (fifth.allowed) expect(fifth.reached("ip:203.0.113.1")).toBe(false);
  });
});
