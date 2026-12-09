"use server";

import { redirect } from "next/navigation";
import { crearPerfil, FORMATO_HANDLE, handleOcupado } from "@/lib/auth";
import { supabaseServidor } from "@/lib/supabase/servidor";

export type EstadoIngreso = { error: string | null; aviso: string | null; correo: string; handle: string };

/** Sólo rutas internas: evita que `?volver=https://otro-sitio` saque al
 *  usuario de la plataforma después de ingresar. */
function destino(v: FormDataEntryValue | null) {
  const s = typeof v === "string" ? v : "";
  return s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/\\") ? s : "/problemas";
}

/** Los errores de Supabase Auth vienen en inglés; se traducen por su código. */
function mensaje(codigo: string | undefined, original: string): string {
  switch (codigo) {
    case "invalid_credentials":
      return "Correo o contraseña incorrectos.";
    case "user_already_exists":
    case "email_exists":
      return "Ya existe una cuenta con ese correo. Ingresa en vez de registrarte.";
    case "weak_password":
      return "La contraseña es muy débil: usa al menos 8 caracteres.";
    case "email_address_invalid":
      return "Ese correo no es válido.";
    case "email_not_confirmed":
      return "Tu correo todavía no está confirmado. Revisa tu bandeja de entrada.";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "Demasiados intentos seguidos. Espera un minuto y vuelve a probar.";
    case "signup_disabled":
      return "El registro de cuentas nuevas está desactivado.";
    default:
      return original || "Algo falló. Inténtalo de nuevo.";
  }
}

/** Ingresa, o crea la cuenta y su perfil, según el campo `modo`. */
export async function ingresar(_previo: EstadoIngreso, form: FormData): Promise<EstadoIngreso> {
  const correo = String(form.get("correo") ?? "").trim().toLowerCase();
  const clave = String(form.get("clave") ?? "");
  const handle = String(form.get("handle") ?? "").trim();
  const registro = form.get("modo") === "registro";
  const estado = (error: string | null, aviso: string | null = null): EstadoIngreso => ({ error, aviso, correo, handle });

  if (!correo || !clave) return estado("Escribe tu correo y tu contraseña.");

  const supabase = await supabaseServidor();

  if (registro) {
    if (!FORMATO_HANDLE.test(handle)) {
      return estado("El nombre de usuario debe tener de 3 a 20 caracteres: letras, números, «.», «-» o «_».");
    }
    if (clave.length < 8) return estado("La contraseña debe tener al menos 8 caracteres.");
    if (clave !== String(form.get("clave2") ?? "")) return estado("Las contraseñas no coinciden.");
    if (await handleOcupado(handle)) return estado(`El nombre «${handle}» ya está tomado. Elige otro.`);

    const { data, error } = await supabase.auth.signUp({
      email: correo,
      password: clave,
      options: { data: { handle } },
    });
    if (error) return estado(mensaje(error.code, error.message));
    if (!data.user) return estado("No se pudo crear la cuenta. Inténtalo de nuevo.");

    // Con «Confirm email» activo en Supabase no hay sesión hasta confirmar.
    if (!data.session) {
      return estado(null, "Cuenta creada. Te enviamos un correo: confírmalo y después ingresa.");
    }
    await crearPerfil(data.user.id, correo, handle);
  } else {
    const { error } = await supabase.auth.signInWithPassword({ email: correo, password: clave });
    if (error) return estado(mensaje(error.code, error.message));
  }

  // Fuera de cualquier try: redirect() funciona lanzando una excepción.
  redirect(destino(form.get("volver")));
}

export async function salir() {
  const supabase = await supabaseServidor();
  await supabase.auth.signOut();
  redirect("/");
}
