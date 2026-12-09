"use client";

import { useActionState, useState } from "react";
import { ingresar, type EstadoIngreso } from "@/lib/acciones/sesion";

const INICIAL: EstadoIngreso = { error: null, aviso: null, correo: "", handle: "" };

/** Ingreso y registro en la misma caja: lo único que cambia es `modo`. */
export default function FormularioIngreso({ volver, registroInicial }: { volver: string; registroInicial: boolean }) {
  const [modo, setModo] = useState<"ingreso" | "registro">(registroInicial ? "registro" : "ingreso");
  const [estado, accion, pendiente] = useActionState(ingresar, INICIAL);
  const registro = modo === "registro";

  return (
    <>
      <div className="filtro filtro--claro" role="tablist" aria-label="Ingresar o crear cuenta">
        <button
          type="button"
          role="tab"
          aria-selected={!registro}
          className={registro ? undefined : "on"}
          onClick={() => setModo("ingreso")}
        >
          Ingresar
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={registro}
          className={registro ? "on" : undefined}
          onClick={() => setModo("registro")}
        >
          Crear cuenta
        </button>
      </div>

      <form className="login form-ingreso" action={accion}>
        <input type="hidden" name="modo" value={modo} />
        <input type="hidden" name="volver" value={volver} />

        {registro && (
          <>
            <label htmlFor="handle">Nombre de usuario</label>
            <input
              id="handle"
              name="handle"
              type="text"
              autoComplete="username"
              defaultValue={estado.handle}
              placeholder="tu_nombre"
              pattern="[A-Za-z0-9_.\-]{3,20}"
              title="De 3 a 20 caracteres: letras, números, «.», «-» o «_»."
              required
            />
          </>
        )}

        <label htmlFor="correo">Correo</label>
        <input
          id="correo"
          name="correo"
          type="email"
          autoComplete="email"
          defaultValue={estado.correo}
          placeholder="nombre@alumnos.uach.cl"
          required
        />

        <label htmlFor="clave">Contraseña</label>
        <input
          id="clave"
          name="clave"
          type="password"
          autoComplete={registro ? "new-password" : "current-password"}
          minLength={registro ? 8 : undefined}
          required
        />

        {registro && (
          <>
            <label htmlFor="clave2">Repite la contraseña</label>
            <input id="clave2" name="clave2" type="password" autoComplete="new-password" minLength={8} required />
          </>
        )}

        {estado.error && (
          <p className="form-error" role="alert">
            {estado.error}
          </p>
        )}
        {estado.aviso && (
          <p className="form-aviso form-aviso--suelto" role="status">
            {estado.aviso}
          </p>
        )}

        <button className="btn" type="submit" disabled={pendiente}>
          {pendiente ? "Un momento…" : registro ? "Crear cuenta" : "Ingresar"}
        </button>
      </form>
    </>
  );
}
