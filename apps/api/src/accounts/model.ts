import type { Selectable } from "kysely";
import { z } from "zod";
import type { AccountsTable, Role, RouteView } from "../db/schema.ts";
import { ROLES, ROUTE_VIEWS } from "./fields.ts";

export interface Account {
  id: number;
  email: string;
  name: string;
  passwordHash: string;
  mustChangePassword: boolean;
  passwordExpiresAt: Date | null;
  role: Role;
  active: boolean;
  timeZone: string;
  createdAt: Date;
  lastAccessAt: Date | null;
  routeView: RouteView;
}

/** Único lugar donde los 0 y 1 de MariaDB pasan a ser booleanos. */
export function toAccount(row: Selectable<AccountsTable>): Account {
  return {
    id: row.id,
    email: row.correo,
    name: row.nombre,
    passwordHash: row.clave_hash,
    mustChangePassword: Boolean(row.clave_temporal),
    passwordExpiresAt: row.clave_caduca_en,
    role: row.rol,
    active: Boolean(row.activa),
    timeZone: row.zona_horaria,
    createdAt: row.creada_en,
    lastAccessAt: row.ultimo_acceso_en,
    routeView: row.vista_rutas,
  };
}

/** Lo común a la cuenta propia y a la listada. Lo personal va solo en la propia. */
const accountSchema = z.object({
  id: z.number().int(),
  correo: z.string(),
  nombre: z.string(),
  rol: z.enum(ROLES),
  zonaHoraria: z.string(),
  cambioPendiente: z.boolean(),
});

/** Lo que una persona ve de su propia cuenta. */
export const ownAccountSchema = accountSchema.extend({
  vistaRutas: z.enum(ROUTE_VIEWS),
  avatarEn: z.iso.datetime().nullable(),
});

/** Lo que ve un administrador: ni contraseñas ni nada de las rutas. */
export const listedAccountSchema = accountSchema.extend({
  activa: z.boolean(),
  creadaEn: z.iso.datetime(),
  ultimoAccesoEn: z.iso.datetime().nullable(),
});

export type OwnAccount = z.infer<typeof ownAccountSchema>;
export type ListedAccount = z.infer<typeof listedAccountSchema>;

function accountView(account: Account): z.infer<typeof accountSchema> {
  return {
    id: account.id,
    correo: account.email,
    nombre: account.name,
    rol: account.role,
    zonaHoraria: account.timeZone,
    cambioPendiente: account.mustChangePassword,
  };
}

export function ownView(account: Account, avatarAt: Date | null): OwnAccount {
  return {
    ...accountView(account),
    vistaRutas: account.routeView,
    avatarEn: avatarAt?.toISOString() ?? null,
  };
}

export function listedView(account: Account): ListedAccount {
  return {
    ...accountView(account),
    activa: account.active,
    creadaEn: account.createdAt.toISOString(),
    ultimoAccesoEn: account.lastAccessAt?.toISOString() ?? null,
  };
}
