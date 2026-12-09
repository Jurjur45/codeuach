// El cliente de la base de datos (Supabase, vía Prisma). Sólo en el servidor.
//
// La página se conecta por DATABASE_URL, el "Transaction pooler" de Supabase
// (puerto 6543), que aguanta muchas conexiones cortas como las de Vercel. El
// adaptador de pg no usa sentencias preparadas con nombre, que ese pooler no
// admite, así que no hace falta configurar nada más.

import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

function crear() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Falta DATABASE_URL en .env.local: es la conexión a la base de Supabase.");
  }
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

// En desarrollo, cada recarga en caliente volvería a importar este módulo y
// abriría un pool nuevo hasta agotar las conexiones de Supabase. Se guarda en
// globalThis para reutilizar siempre el mismo.
const global = globalThis as unknown as { prisma?: PrismaClient };

/** Se crea en el primer uso: así el build no exige DATABASE_URL. */
export function db(): PrismaClient {
  global.prisma ??= crear();
  return global.prisma;
}
