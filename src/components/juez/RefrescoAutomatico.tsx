"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Vuelve a pedir la página al servidor cada `cadaMs` mientras esté montado.
 * Sirve para un problema recién creado: el juez tarda unos segundos en correr
 * la solución oficial y pasar de «preparando» a «listo».
 */
export default function RefrescoAutomatico({ cadaMs = 2000, maximo = 60 }: { cadaMs?: number; maximo?: number }) {
  const router = useRouter();
  useEffect(() => {
    let veces = 0;
    const id = window.setInterval(() => {
      if (++veces > maximo) return window.clearInterval(id);
      router.refresh();
    }, cadaMs);
    return () => window.clearInterval(id);
  }, [router, cadaMs, maximo]);
  return null;
}
