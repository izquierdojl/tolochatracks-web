import type { ColumnType, Generated } from "kysely";

/** MariaDB devuelve 0 y 1: se convierten al leer la cuenta, en un único lugar. */
export type Bool = ColumnType<number | boolean, boolean, boolean>;

export type Role = "persona" | "administrador";

export interface AccountsTable {
  id: Generated<number>;
  correo: string;
  nombre: string;
  clave_hash: string;
  clave_temporal: Bool;
  /** Nulo: la contraseña no caduca. */
  clave_caduca_en: Date | null;
  rol: Role;
  activa: Bool;
  zona_horaria: string;
  creada_en: Date;
  ultimo_acceso_en: Date | null;
}

export interface SessionsTable {
  id_hash: Buffer;
  cuenta_id: number;
  mantener: Bool;
  creada_en: Date;
  usada_en: Date;
}

export interface Schema {
  cuentas: AccountsTable;
  sesiones: SessionsTable;
}
