// El puente entre el juez y nuestra base.
//
// El juez ve todos los envíos como de la cuenta de servicio; quién envió qué
// sólo queda aquí. Cada envío se guarda en `envios` en el mismo momento en que
// se manda al juez, y su veredicto se copia cuando el juez termina.

import "server-only";
import type { EstadoEnvio, EstadoProblema, Lenguaje, Veredicto } from "@/generated/prisma/enums";
import { db } from "./db";
import * as juez from "./juez/api";
import * as traducir from "./juez/traducir";
import type { Intento, Lenguaje as LenguajeVista, Veredicto as VeredictoVista } from "./tipos";

// --- Traducciones entre la vista y la base ------------------------------------

const A_DB_VEREDICTO: Record<VeredictoVista, Veredicto> = {
  ac: "ACEPTADO",
  wa: "INCORRECTO",
  tle: "TIEMPO_EXCEDIDO",
  mle: "ERROR_EJECUCION",
  re: "ERROR_EJECUCION",
  ce: "ERROR_COMPILACION",
  ie: "ERROR_INTERNO",
};
const DE_DB_VEREDICTO: Record<Veredicto, VeredictoVista> = {
  ACEPTADO: "ac",
  INCORRECTO: "wa",
  TIEMPO_EXCEDIDO: "tle",
  ERROR_EJECUCION: "re",
  ERROR_COMPILACION: "ce",
  ERROR_INTERNO: "ie",
};
const A_DB_ESTADO: Record<Intento["estado"], EstadoEnvio> = { cola: "EN_COLA", juzgando: "JUZGANDO", listo: "LISTO" };
const DE_DB_ESTADO: Record<EstadoEnvio, Intento["estado"]> = { EN_COLA: "cola", JUZGANDO: "juzgando", LISTO: "listo" };
const A_DB_LENGUAJE: Record<LenguajeVista, Lenguaje> = { cpp: "CPP", python: "PYTHON" };
const DE_DB_LENGUAJE: Record<Lenguaje, LenguajeVista> = { CPP: "cpp", PYTHON: "python" };
const A_DB_ESTADO_PROBLEMA = { preparando: "PREPARANDO", listo: "LISTO", error: "ERROR" } as const satisfies Record<
  string,
  EstadoProblema
>;

export const estadoProblemaDb = (e: keyof typeof A_DB_ESTADO_PROBLEMA): EstadoProblema => A_DB_ESTADO_PROBLEMA[e];

// --- Problemas ------------------------------------------------------------------

/**
 * La fila local de un problema del juez, creándola si no existe. Los problemas
 * creados directo en el juez (sin pasar por CodeUACh) no la tienen hasta que
 * alguien les envía algo.
 */
export async function asegurarProblema(juezId: number): Promise<{ id: string; titulo: string }> {
  const local = await db().problema.findUnique({ where: { juezId }, select: { id: true, titulo: true } });
  if (local) return local;

  const p = await juez.verProblema(juezId);
  return db().problema.upsert({
    where: { juezId },
    update: {},
    create: {
      juezId,
      slug: `p${juezId}`,
      titulo: p.name,
      estado: estadoProblemaDb(p.status === "ready" ? "listo" : p.status === "error" ? "error" : "preparando"),
    },
    select: { id: true, titulo: true },
  });
}

// --- Envíos ---------------------------------------------------------------------

const seleccion = {
  juezId: true,
  lenguaje: true,
  estado: true,
  veredicto: true,
  casosCorrectos: true,
  casosTotales: true,
  tiempoMaxMs: true,
  detalle: true,
  enviadoEn: true,
  problema: { select: { juezId: true, titulo: true } },
  usuario: { select: { handle: true, rating: true } },
} as const;

type FilaEnvio = {
  juezId: number;
  lenguaje: Lenguaje;
  estado: EstadoEnvio;
  veredicto: Veredicto | null;
  casosCorrectos: number | null;
  casosTotales: number | null;
  tiempoMaxMs: number | null;
  detalle: string | null;
  enviadoEn: Date;
  problema: { juezId: number; titulo: string };
  usuario: { handle: string; rating: number };
};

function aIntento(f: FilaEnvio): Intento {
  return {
    id: f.juezId,
    problemaId: f.problema.juezId,
    problema: f.problema.titulo,
    usuario: f.usuario,
    lenguaje: DE_DB_LENGUAJE[f.lenguaje],
    estado: DE_DB_ESTADO[f.estado],
    veredicto: f.veredicto ? DE_DB_VEREDICTO[f.veredicto] : null,
    casosOk: f.casosCorrectos,
    casosTotales: f.casosTotales,
    tiempoMs: f.tiempoMaxMs,
    detalle: f.detalle,
    enviadoEn: f.enviadoEn.toISOString(),
  };
}

/** Lo que cambia de un envío cuando el juez avanza. */
function datosDeResultado(i: Intento) {
  return {
    estado: A_DB_ESTADO[i.estado],
    veredicto: i.veredicto ? A_DB_VEREDICTO[i.veredicto] : null,
    casosCorrectos: i.casosOk,
    casosTotales: i.casosTotales,
    tiempoMaxMs: i.tiempoMs,
    detalle: i.detalle,
    juzgadoEn: i.estado === "listo" ? new Date() : null,
  };
}

/** Guarda un envío recién aceptado por el juez, a nombre de quien lo mandó. */
export async function registrarEnvio(
  intento: Intento,
  usuarioId: string,
  codigo: string,
): Promise<Intento> {
  const problema = await asegurarProblema(intento.problemaId);
  const fila = await db().envio.create({
    data: {
      juezId: intento.id,
      usuarioId,
      problemaId: problema.id,
      lenguaje: A_DB_LENGUAJE[intento.lenguaje],
      codigoFuente: codigo,
      enviadoEn: new Date(intento.enviadoEn),
      ...datosDeResultado(intento),
    },
    select: seleccion,
  });
  return aIntento(fila);
}

/**
 * Copia el estado que informa el juez. Sólo toca envíos que todavía no estaban
 * listos: un veredicto final no se reescribe.
 */
export async function guardarResultado(i: Intento): Promise<void> {
  await db().envio.updateMany({
    where: { juezId: i.id, estado: { not: "LISTO" } },
    data: datosDeResultado(i),
  });
}

/**
 * Le pregunta al juez por los envíos que quedaron en cola o juzgándose (por
 * ejemplo, porque quien envió cerró la pestaña) y guarda lo que responda.
 * Se llama al cargar las listas, así ningún envío queda colgado para siempre.
 */
async function completarPendientes(filas: FilaEnvio[]): Promise<FilaEnvio[]> {
  const pendientes = filas.filter((f) => f.estado !== "LISTO").slice(0, 20);
  if (pendientes.length === 0) return filas;

  const frescos = new Map<number, Intento>();
  await Promise.all(
    pendientes.map(async (f) => {
      try {
        const i = traducir.intento(await juez.verEnvio(f.juezId));
        if (i.estado === DE_DB_ESTADO[f.estado]) return; // sigue igual
        await guardarResultado(i);
        frescos.set(f.juezId, i);
      } catch {
        // Si el juez no responde, se intenta de nuevo en la próxima carga.
      }
    }),
  );

  return filas.map((f) => {
    const i = frescos.get(f.juezId);
    return i ? { ...f, ...datosDeResultado(i) } : f;
  });
}

/** Los envíos más recientes, de todos o de un problema, ya con su autor. */
export async function listarEnvios(
  filtro: { problemaJuezId?: number; usuarioId?: string; limite?: number } = {},
): Promise<Intento[]> {
  const filas = await db().envio.findMany({
    where: {
      ...(filtro.problemaJuezId ? { problema: { juezId: filtro.problemaJuezId } } : {}),
      ...(filtro.usuarioId ? { usuarioId: filtro.usuarioId } : {}),
    },
    orderBy: { enviadoEn: "desc" },
    take: filtro.limite ?? 100,
    select: seleccion,
  });
  return (await completarPendientes(filas)).map(aIntento);
}

/** Borra la copia local de un problema y todo lo que cuelga de él. El juez ya
 *  borró sus envíos; aquí se borran los nuestros. */
export async function olvidarProblema(juezId: number): Promise<void> {
  const local = await db().problema.findUnique({ where: { juezId }, select: { id: true } });
  if (!local) return;
  await db().$transaction([
    db().envio.deleteMany({ where: { problemaId: local.id } }),
    db().asignacionProblema.deleteMany({ where: { problemaId: local.id } }),
    db().problema.delete({ where: { id: local.id } }),
  ]);
}
