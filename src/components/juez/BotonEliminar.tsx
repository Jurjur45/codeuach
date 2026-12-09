"use client";

import { useState, useTransition } from "react";
import { eliminarProblema } from "@/lib/acciones/juez";

/** Borra el problema y todos sus envíos, después de confirmar. */
export default function BotonEliminar({ problemaId, nombre }: { problemaId: number; nombre: string }) {
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function eliminar() {
    if (!window.confirm(`¿Eliminar «${nombre}»? Se borran también todos sus envíos. No se puede deshacer.`)) return;
    setError(null);
    iniciar(async () => {
      const r = await eliminarProblema(problemaId);
      // Si salió bien, la acción redirige a /problemas y no se llega aquí.
      if (r && !r.ok) setError(r.error);
    });
  }

  return (
    <>
      <button type="button" className="btn btn--peligro" onClick={eliminar} disabled={pendiente}>
        {pendiente ? "Eliminando…" : "Eliminar problema"}
      </button>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
