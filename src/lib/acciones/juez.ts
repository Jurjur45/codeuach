"use server";

// Las acciones que escriben en el juez y en nuestra base. Una Server Action es
// un endpoint público: aunque la interfaz ya valide, aquí se vuelve a validar
// todo lo que llega del navegador, y se exige sesión.
//
// Al juez se entra siempre con la cuenta de servicio; quién hizo cada cosa
// queda registrado en nuestra base.

import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { db } from "@/lib/db";
import * as juez from "@/lib/juez/api";
import * as traducir from "@/lib/juez/traducir";
import { estadoProblemaDb, olvidarProblema, registrarEnvio } from "@/lib/sincronizar";
import type { Intento, Lenguaje } from "@/lib/tipos";

export type Resultado<T> = { ok: true; valor: T } | { ok: false; error: string };

const LENGUAJES: readonly Lenguaje[] = ["cpp", "python"];
const esLenguaje = (x: unknown): x is Lenguaje => LENGUAJES.includes(x as Lenguaje);
const fallo = (error: string): { ok: false; error: string } => ({ ok: false, error });
const SIN_SESION = "Tu sesión expiró. Vuelve a ingresar.";

/** Corre la llamada al juez y convierte sus errores en un mensaje para la
 *  interfaz. `porCodigo` reemplaza el mensaje del juez por uno más claro. */
async function intentar<T>(fn: () => Promise<T>, porCodigo: Record<number, string> = {}): Promise<Resultado<T>> {
  try {
    return { ok: true, valor: await fn() };
  } catch (e) {
    if (!(e instanceof juez.ErrorJuez)) throw e;
    return fallo(porCodigo[e.status] ?? e.message);
  }
}

// --- Envíos -------------------------------------------------------------------

/** El límite del juez: 64 000 caracteres de código. */
const MAX_CODIGO = 64_000;

export async function enviarSolucion(
  problemaId: number,
  lenguaje: Lenguaje,
  codigo: string,
): Promise<Resultado<Intento>> {
  if (!Number.isInteger(problemaId) || problemaId <= 0) return fallo("Elige un problema.");
  if (!esLenguaje(lenguaje)) return fallo("Lenguaje no soportado.");
  if (typeof codigo !== "string" || !codigo.trim()) return fallo("El código está vacío.");
  if (codigo.length > MAX_CODIGO) return fallo("El código pasa del límite de 64 KB.");

  const usuario = await usuarioActual();
  if (!usuario) return fallo(SIN_SESION);

  const r = await intentar(async () => traducir.intento(await juez.enviar(problemaId, lenguaje, codigo)), {
    404: "Ese problema ya no existe.",
    409: "El problema todavía no está listo para recibir envíos.",
    422: "Ese lenguaje no está permitido en este problema.",
  });
  if (!r.ok) return r;

  // El juez ya lo aceptó: ahora queda a nombre de quien lo mandó. Si esto
  // falla, el envío se juzga igual pero sin autor, y es mejor decirlo.
  try {
    return { ok: true, valor: await registrarEnvio(r.valor, usuario.id, codigo) };
  } catch (e) {
    console.error("No se pudo guardar el envío", r.valor.id, e);
    return fallo(`El juez recibió tu envío (#${r.valor.id}), pero no se pudo guardar a tu nombre. Avísale al equipo.`);
  }
}

// --- Problemas ----------------------------------------------------------------

export type NuevoProblema = {
  nombre: string;
  enunciado: string;
  restricciones: string;
  lenguajes: Lenguaje[];
  lenguajeSolucion: Lenguaje;
  solucion: string;
  ejemplos: string[];
  casos: string[];
  limiteTiempoMs: number;
  limiteMemoriaMb: number;
};

/** Saltos de línea de Windows fuera, y siempre un salto al final: es lo que
 *  espera un programa que lee línea por línea. */
function entrada(s: string) {
  const t = s.replace(/\r\n?/g, "\n");
  return t.endsWith("\n") ? t : `${t}\n`;
}

const enRango = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;

export async function crearProblema(p: NuevoProblema): Promise<Resultado<never>> {
  if (!p || typeof p !== "object") return fallo("Datos inválidos.");
  const nombre = String(p.nombre ?? "").trim();
  const lenguajes = Array.isArray(p.lenguajes) ? [...new Set(p.lenguajes.filter(esLenguaje))] : [];
  const ejemplos = (Array.isArray(p.ejemplos) ? p.ejemplos : []).filter((e) => typeof e === "string" && e.trim());
  const casos = (Array.isArray(p.casos) ? p.casos : []).filter((c) => typeof c === "string" && c.trim());

  if (!nombre || nombre.length > 255) return fallo("El nombre es obligatorio (hasta 255 caracteres).");
  if (typeof p.enunciado !== "string" || !p.enunciado.trim()) return fallo("Escribe el enunciado.");
  if (lenguajes.length === 0) return fallo("Elige al menos un lenguaje permitido.");
  if (!lenguajes.includes(p.lenguajeSolucion)) return fallo("La solución oficial debe estar en un lenguaje permitido.");
  if (typeof p.solucion !== "string" || !p.solucion.trim()) return fallo("Falta la solución oficial.");
  if (p.solucion.length > MAX_CODIGO) return fallo("La solución pasa del límite de 64 KB.");
  if (casos.length < 1 || casos.length > 50) return fallo("Agrega entre 1 y 50 casos ocultos.");
  if (ejemplos.length > 20) return fallo("Hay un máximo de 20 ejemplos.");
  if (!enRango(p.limiteTiempoMs, 100, 10_000)) return fallo("El límite de tiempo va de 100 a 10 000 ms.");
  if (!enRango(p.limiteMemoriaMb, 16, 1024)) return fallo("El límite de memoria va de 16 a 1024 MB.");

  const usuario = await usuarioActual();
  if (!usuario) return fallo(SIN_SESION);

  const r = await intentar(() =>
    juez.crearProblema({
      name: nombre,
      description: p.enunciado,
      constraints: typeof p.restricciones === "string" ? p.restricciones : "",
      languages: lenguajes,
      solution_language: p.lenguajeSolucion,
      solution_code: p.solucion,
      examples: ejemplos.map((e) => ({ input: entrada(e) })),
      test_inputs: casos.map(entrada),
      time_limit_ms: p.limiteTiempoMs,
      memory_limit_mb: p.limiteMemoriaMb,
    }),
  );
  if (!r.ok) return r;

  // La copia local con su autor. Si falla, el problema existe igual en el
  // juez y se crea sin autor la primera vez que alguien le envíe algo.
  try {
    await db().problema.create({
      data: {
        juezId: r.valor.id,
        slug: `p${r.valor.id}`,
        titulo: r.valor.name,
        estado: estadoProblemaDb(traducir.problemaResumen(r.valor).estado),
        autorId: usuario.id,
      },
    });
  } catch (e) {
    console.error("No se pudo guardar el problema", r.valor.id, e);
  }

  // El problema nace «preparando»: su página se refresca sola hasta que esté listo.
  redirect(`/problemas/${r.valor.id}`);
}

/** Puede eliminar quien lo creó, o un administrador. Un problema que se creó
 *  directo en el juez no tiene autor conocido: cualquiera con sesión. */
export async function eliminarProblema(problemaId: number): Promise<Resultado<never>> {
  if (!Number.isInteger(problemaId) || problemaId <= 0) return fallo("Problema inválido.");

  const usuario = await usuarioActual();
  if (!usuario) return fallo(SIN_SESION);
  const local = await db().problema.findUnique({ where: { juezId: problemaId }, select: { autorId: true } });
  if (local?.autorId && local.autorId !== usuario.id && usuario.rol !== "ADMIN") {
    return fallo("Sólo quien creó el problema puede eliminarlo.");
  }

  const r = await intentar(() => juez.eliminarProblema(problemaId), { 404: "Ese problema ya no existe." });
  if (!r.ok) return r;
  await olvidarProblema(problemaId);
  redirect("/problemas");
}
