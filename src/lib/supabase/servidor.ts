// El cliente de Supabase Auth para el servidor: páginas, Server Actions y
// Route Handlers. Lee y escribe la sesión en las cookies de la petición.
// Se crea uno por petición, nunca se comparte.

import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { configSupabase } from "./config";

export async function supabaseServidor() {
  const config = configSupabase();
  if (!config) {
    throw new Error(
      "Faltan NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY en .env.local: son los datos del login.",
    );
  }

  const almacen = await cookies();
  return createServerClient(config.url, config.clave, {
    cookies: {
      getAll: () => almacen.getAll(),
      setAll(aGuardar) {
        try {
          for (const { name, value, options } of aGuardar) almacen.set(name, value, options);
        } catch {
          // Desde una página (Server Component) no se pueden escribir cookies.
          // No importa: src/proxy.ts ya renovó la sesión antes de llegar aquí.
        }
      },
    },
  });
}
