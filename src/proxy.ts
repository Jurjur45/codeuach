// Corre antes de cada página (en Next 16 este archivo reemplaza a middleware.ts).
//
// Su único trabajo es mantener viva la sesión de Supabase: si el token de
// acceso venció, lo renueva con el de refresco y escribe las cookies nuevas en
// la respuesta. Las páginas no pueden escribir cookies, así que sin esto la
// sesión se cortaría a la hora de ingresar.

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { configSupabase } from "@/lib/supabase/config";

export async function proxy(request: NextRequest) {
  let respuesta = NextResponse.next({ request });
  const config = configSupabase();
  if (!config) return respuesta; // sin Supabase configurado, el sitio sigue andando sin login

  const supabase = createServerClient(config.url, config.clave, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(aGuardar, encabezados) {
        // Las cookies nuevas van en la petición (para la página que viene) y
        // en la respuesta (para el navegador).
        for (const { name, value } of aGuardar) request.cookies.set(name, value);
        respuesta = NextResponse.next({ request });
        for (const { name, value, options } of aGuardar) respuesta.cookies.set(name, value, options);
        // Una respuesta que trae una sesión nunca debe quedar en un caché compartido.
        for (const [k, v] of Object.entries(encabezados)) respuesta.headers.set(k, v);
      },
    },
  });

  // Valida el token y, si hace falta, lo renueva (y llama a setAll).
  await supabase.auth.getClaims();
  return respuesta;
}

export const config = {
  // Todo menos los archivos estáticos.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|rangos/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
