// Configuración de la CLI de Prisma (migraciones, generate, studio).
//
// Prisma 7 no lee .env por su cuenta y Next.js guarda los secretos en
// .env.local, así que se carga ese archivo a mano.
//
// Las migraciones van por DIRECT_URL (el "Session pooler" de Supabase, puerto
// 5432): el "Transaction pooler" que usa la página no sirve para migrar.

import { config } from "dotenv";
import { defineConfig } from "prisma/config";

config({ path: ".env.local", quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Sin `env()` a propósito: `prisma generate` no necesita base y no debe
    // fallar si todavía no está configurada.
    url: process.env.DIRECT_URL,
  },
});
