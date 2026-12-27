// Sube los archivos de uno en uno. No depende de React.
import { ApiError } from "../api/client.ts";

export const MAX_FILES = 100;
export const MAX_FILE_BYTES = 25 * 1024 * 1024;

export interface Notice {
  codigo: string;
  mensaje: string;
}

export interface RouteResult {
  indice: number;
  nombre: string | null;
  estado: "importada" | "reemplazada" | "repetida" | "rechazada";
  ruta: {
    id: number;
    inicio: string;
    actividad: "correr" | "caminar" | "senderismo" | "bicicleta" | "otras";
    distanciaMetros: number;
    tiempoActivoSegundos: number;
  } | null;
  reemplazable: boolean;
  motivo: Notice | null;
  avisos: Notice[];
}

/** Sube un archivo o, con `replace`, reemplaza con él esa ruta. */
export type Upload = (file: File, replace?: number) => Promise<{ resultados: RouteResult[] }>;

export type ItemResult = RouteResult & { replacing?: boolean; error?: string };

export interface Item {
  id: number;
  name: string;
  /** `error`: se puede reintentar. `rejected`: el archivo no sirve. */
  status: "pending" | "uploading" | "done" | "rejected" | "error";
  results: ItemResult[];
  error?: string;
}

type Job = { item: number; replace?: number };

/** Errores tras los que no se debe enviar nada más. */
const STOP_CODES = new Set(["UNAUTHENTICATED", "FORBIDDEN", "PASSWORD_CHANGE_REQUIRED"]);
/** Rechazos del propio archivo: reintentar daría lo mismo. */
const FINAL_STATUSES = new Set([413, 422]);

const messageOf = (error: unknown) =>
  error instanceof ApiError ? error.message : "No se ha podido subir el archivo";

export class ImportQueue {
  private items: readonly Item[] = [];
  private files = new Map<number, File>();
  private jobs: Job[] = [];
  private listeners = new Set<() => void>();
  private nextId = 1;
  private running = false;
  private stopped = false;
  private readonly upload: Upload;

  constructor(upload: Upload) {
    this.upload = upload;
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  readonly snapshot = () => this.items;

  /** Sustituye la lista por estos archivos. Si son demasiados, no hace nada y lo indica. */
  add(files: readonly File[]): boolean {
    if (files.length > MAX_FILES) return false;
    this.files = new Map();
    this.jobs = [];
    this.items = files.map((file): Item => {
      const id = this.nextId++;
      const item: Item = { id, name: file.name, status: "pending", results: [] };
      if (file.size > MAX_FILE_BYTES) {
        return { ...item, status: "rejected", error: "Supera el máximo de 25 MB" };
      }
      this.files.set(id, file);
      this.jobs.push({ item: id });
      return item;
    });
    this.notify();
    void this.run();
    return true;
  }

  retry(id: number): void {
    if (this.find(id)?.status !== "error") return;
    this.update(id, { status: "pending", error: undefined });
    this.jobs.push({ item: id });
    void this.run();
  }

  replace(id: number, index: number): void {
    const result = this.find(id)?.results.find((r) => r.indice === index);
    if (!result?.reemplazable || result.replacing) return;
    this.updateResult(id, index, { replacing: true, error: undefined });
    this.jobs.push({ item: id, replace: index });
    void this.run();
  }

  start(): void {
    this.stopped = false;
    void this.run();
  }

  /** No se envía nada más; lo que esté en curso termina. */
  stop(): void {
    this.stopped = true;
  }

  private async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    while (!this.stopped) {
      const job = this.jobs.shift();
      if (!job) break;
      if (job.replace === undefined) await this.send(job.item);
      else await this.sendReplacement(job.item, job.replace);
    }
    this.running = false;
  }

  private async send(id: number): Promise<void> {
    this.update(id, { status: "uploading" });
    try {
      const { resultados } = await this.upload(this.files.get(id)!);
      this.update(id, { status: "done", results: resultados });
    } catch (error) {
      this.stopOn(error);
      const final = error instanceof ApiError && FINAL_STATUSES.has(error.status);
      this.update(id, { status: final ? "rejected" : "error", error: messageOf(error) });
    }
  }

  private async sendReplacement(id: number, index: number): Promise<void> {
    const file = this.files.get(id);
    const target = this.find(id)?.results.find((r) => r.indice === index)?.ruta?.id;
    // La lista puede haberse sustituido mientras esperaba.
    if (!file || target === undefined) return;
    try {
      const { resultados } = await this.upload(file, target);
      const replaced = resultados.find((r) => r.estado === "reemplazada");
      if (replaced) {
        this.updateResult(id, index, { ...replaced, indice: index, replacing: false });
      }
    } catch (error) {
      this.stopOn(error);
      this.updateResult(id, index, { replacing: false, error: messageOf(error) });
    }
  }

  private stopOn(error: unknown): void {
    if (error instanceof ApiError && STOP_CODES.has(error.code)) this.stop();
  }

  private find(id: number) {
    return this.items.find((item) => item.id === id);
  }

  private update(id: number, changes: Partial<Item>): void {
    this.items = this.items.map((item) => (item.id === id ? { ...item, ...changes } : item));
    this.notify();
  }

  private updateResult(id: number, index: number, changes: Partial<ItemResult>): void {
    const results = this.find(id)?.results.map((result) =>
      result.indice === index ? { ...result, ...changes } : result,
    );
    if (results) this.update(id, { results });
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }
}

export const isBusy = (items: readonly Item[]) =>
  items.some(
    (item) =>
      item.status === "pending" ||
      item.status === "uploading" ||
      item.results.some((result) => result.replacing),
  );

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** Lo que se anuncia: cuántos van y, al terminar, el resumen. */
export function progressText(items: readonly Item[]): string {
  if (!items.length) return "";
  const finished = items.filter((i) => i.status !== "pending" && i.status !== "uploading").length;
  if (finished < items.length) return `Subiendo: ${finished} de ${items.length} archivos`;

  const results = items.flatMap((item) => item.results);
  const count = (estado: RouteResult["estado"]) =>
    results.filter((result) => result.estado === estado).length;
  const rejected = count("rechazada") + items.filter((i) => i.status === "rejected").length;
  const failed = items.filter((i) => i.status === "error").length;
  return [
    `Terminado: ${plural(count("importada"), "ruta importada", "rutas importadas")}`,
    plural(count("reemplazada"), "reemplazada", "reemplazadas"),
    plural(count("repetida"), "omitida por repetida", "omitidas por repetidas"),
    plural(rejected, "rechazada", "rechazadas"),
    ...(failed ? [plural(failed, "archivo sin subir", "archivos sin subir")] : []),
  ].join(", ");
}
