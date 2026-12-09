// La costura entre la interfaz y el origen de los datos.
//
// Las pantallas sólo conocen los tipos de src/lib/tipos.ts; de dónde salen es
// asunto de este archivo:
//
// - Personas, envíos, ranking, ramos, avisos: nuestra base (Supabase, Prisma).
// - Problemas (enunciado, ejemplos, límites, estado): el juez virtual. La base
//   guarda una copia mínima de cada uno para poder contarlos y enlazarlos.
//
// Si el juez no responde, el error sube hasta src/app/error.tsx. El índice no
// llama al juez, así que sigue funcionando aunque el juez esté caído.

import "server-only";
import { cache } from "react";
import type { Prisma } from "@/generated/prisma/client";
import type { UsuarioActual } from "./auth";
import { db } from "./db";
import { diaEnChile, haceCuanto } from "./formato";
import * as juez from "./juez/api";
import * as traducir from "./juez/traducir";
import { estadoProblemaDb, listarEnvios } from "./sincronizar";
import type {
  Aviso,
  Categoria,
  EstadoEnProblema,
  Estadisticas,
  Fila,
  Intento,
  PerfilUsuario,
  ProblemaDetalle,
  ProblemaResumen,
  TopUsuario,
} from "./tipos";

const DIA_MS = 24 * 60 * 60 * 1000;

// =============================================================================
// Ranking
// =============================================================================

/** Cuántos problemas distintos resolvió cada usuario. */
async function resueltosPorUsuario(): Promise<Map<string, number>> {
  const filas = await db().$queryRaw<{ usuarioId: string; n: number }[]>`
    select "usuarioId", count(distinct "problemaId")::int as n
    from envios
    where veredicto = 'ACEPTADO'
    group by "usuarioId"`;
  return new Map(filas.map((f) => [f.usuarioId, f.n]));
}

/** Cuánto cambió el rating de cada usuario en los últimos 7 días. */
async function deltasDeLaSemana(): Promise<Map<string, number>> {
  const filas = await db().cambioRating.groupBy({
    by: ["usuarioId"],
    where: { ocurridoEn: { gte: new Date(Date.now() - 7 * DIA_MS) } },
    _sum: { delta: true },
  });
  return new Map(filas.map((f) => [f.usuarioId, f._sum.delta ?? 0]));
}

type FilaRanking = Omit<TopUsuario, "yo"> & { id: string };

/**
 * Todos los miembros ordenados: rating, después problemas resueltos, después
 * antigüedad. Se calcula una vez por petición aunque lo pidan varias partes.
 */
const ranking = cache(async (): Promise<FilaRanking[]> => {
  const [usuarios, resueltos, deltas] = await Promise.all([
    db().usuario.findMany({
      where: { desactivadoEn: null },
      select: { id: true, handle: true, rating: true, creadoEn: true, carrera: { select: { nombreCorto: true } } },
    }),
    resueltosPorUsuario(),
    deltasDeLaSemana(),
  ]);

  return usuarios
    .map((u) => ({
      id: u.id,
      usuario: u.handle,
      carrera: u.carrera?.nombreCorto ?? "",
      rating: u.rating,
      resueltos: resueltos.get(u.id) ?? 0,
      delta: deltas.get(u.id) ?? 0,
      creadoEn: u.creadoEn.getTime(),
    }))
    .sort((a, b) => b.rating - a.rating || b.resueltos - a.resueltos || a.creadoEn - b.creadoEn)
    .map((f, i) => ({
      id: f.id,
      usuario: f.usuario,
      carrera: f.carrera,
      rating: f.rating,
      resueltos: f.resueltos,
      delta: f.delta,
      puesto: i + 1,
    }));
});

/** El ranking para mostrar, marcando la fila propia. Sin `limite`, completo. */
export async function obtenerRanking(yoId?: string, limite?: number): Promise<TopUsuario[]> {
  const filas = await ranking();
  return filas.slice(0, limite).map(({ id, ...f }) => ({ ...f, yo: id === yoId }));
}

// =============================================================================
// Portada
// =============================================================================

/** El resumen del usuario con sesión: lo primero que ve al entrar. */
export async function obtenerPerfil(u: UsuarioActual): Promise<PerfilUsuario> {
  const [filas, envios, cambios, carrera] = await Promise.all([
    ranking(),
    db().envio.findMany({
      where: { usuarioId: u.id },
      orderBy: { enviadoEn: "desc" },
      take: 2000,
      select: {
        problemaId: true,
        estado: true,
        veredicto: true,
        enviadoEn: true,
        problema: { select: { titulo: true } },
        asignacion: { select: { ramo: { select: { codigo: true } } } },
      },
    }),
    db().cambioRating.findMany({
      where: { usuarioId: u.id },
      orderBy: { ocurridoEn: "asc" },
      select: { delta: true, valorFinal: true, ocurridoEn: true },
    }),
    db().usuario.findUnique({ where: { id: u.id }, select: { carrera: { select: { nombre: true } } } }),
  ]);

  // --- Puesto y rival -------------------------------------------------------
  const i = filas.findIndex((f) => f.id === u.id);
  const yo = filas[i];
  const otro = i === 0 ? filas[1] : filas[i - 1];

  // --- Problemas y envíos ---------------------------------------------------
  const resueltos = new Set(envios.filter((e) => e.veredicto === "ACEPTADO").map((e) => e.problemaId));
  const tocados = new Set(envios.map((e) => e.problemaId));
  // Un error interno es culpa del juez, no cuenta para la aceptación.
  const juzgados = envios.filter((e) => e.estado === "LISTO" && e.veredicto !== "ERROR_INTERNO");
  const aceptados = juzgados.filter((e) => e.veredicto === "ACEPTADO").length;

  const ultimosResueltos: PerfilUsuario["ultimosResueltos"] = [];
  const vistos = new Set<string>();
  for (const e of envios) {
    if (e.veredicto !== "ACEPTADO" || vistos.has(e.problemaId)) continue;
    vistos.add(e.problemaId);
    ultimosResueltos.push({
      nombre: e.problema.titulo,
      ramo: e.asignacion?.ramo.codigo ?? "Práctica libre",
      cuando: haceCuanto(e.enviadoEn),
    });
    if (ultimosResueltos.length === 3) break;
  }

  // --- Racha: días seguidos (en hora de Chile) resolviendo al menos un ------
  // problema, es decir, con al menos un envío Aceptado. Un envío incorrecto
  // no la mantiene. Vale también volver a resolver uno ya resuelto.
  const dias = new Set(envios.filter((e) => e.veredicto === "ACEPTADO").map((e) => diaEnChile(e.enviadoEn)));
  const anterior = (dia: string) => new Date(Date.parse(`${dia}T12:00:00Z`) - DIA_MS).toISOString().slice(0, 10);
  let dia = diaEnChile(new Date());
  const rachaHoy = dias.has(dia);
  // Si hoy todavía no resuelve nada, la racha de ayer sigue viva hasta la medianoche.
  if (!rachaHoy) dia = anterior(dia);
  let racha = 0;
  while (dias.has(dia)) {
    racha++;
    dia = anterior(dia);
  }

  // --- Rating: al cierre de cada una de las últimas 7 semanas ---------------
  const inicial = cambios.length > 0 ? cambios[0].valorFinal - cambios[0].delta : u.rating;
  const ratingEn = (t: number) => {
    let r = inicial;
    for (const c of cambios) {
      if (c.ocurridoEn.getTime() > t) break;
      r = c.valorFinal;
    }
    return r;
  };
  const ahora = Date.now();
  const historial = Array.from({ length: 7 }, (_, k) => ratingEn(ahora - (6 - k) * 7 * DIA_MS));
  const deltaSemana = cambios
    .filter((c) => c.ocurridoEn.getTime() >= ahora - 7 * DIA_MS)
    .reduce((s, c) => s + c.delta, 0);

  return {
    handle: u.handle,
    carrera: carrera?.carrera?.nombre ?? null,
    rating: u.rating,
    puesto: yo?.puesto ?? filas.length + 1,
    totalUsuarios: filas.length,
    resueltos: resueltos.size,
    intentados: [...tocados].filter((p) => !resueltos.has(p)).length,
    envios: envios.length,
    aceptacion: juzgados.length > 0 ? Math.round((aceptados / juzgados.length) * 100) : 0,
    racha,
    rachaHoy,
    ultimosResueltos,
    deltaSemana,
    historial,
    rival: otro && otro.id !== u.id ? { handle: otro.usuario, rating: otro.rating, puesto: otro.puesto } : null,
  };
}

/** El último envío que cumple `where`, para la columna «Último envío». */
async function ultimoEnvio(where: Prisma.EnvioWhereInput): Promise<Fila["ultimo"]> {
  const e = await db().envio.findFirst({
    where,
    orderBy: { enviadoEn: "desc" },
    select: {
      enviadoEn: true,
      problema: { select: { titulo: true, juezId: true } },
      usuario: { select: { handle: true, rating: true } },
    },
  });
  return e
    ? {
        que: e.problema.titulo,
        href: `/problemas/${e.problema.juezId}`,
        quien: e.usuario.handle,
        rating: e.usuario.rating,
        cuando: haceCuanto(e.enviadoEn),
      }
    : null;
}

/** El icono de carpeta: ¿le queda algo por resolver a quien mira? */
function icono(total: number, resueltosPorMi: number | null): Fila["icono"] {
  if (resueltosPorMi === null || total === 0) return "normal";
  return resueltosPorMi >= total ? "listo" : "nuevo";
}

/** Las secciones de la portada. Por ahora sólo la práctica libre: la
 *  plataforma no usa ramos (las tablas existen en la base, sin uso). */
export async function obtenerCategorias(usuarioId?: string): Promise<Categoria[]> {
  const [listos, enviosPractica, ultimoPractica, misResueltos] = await Promise.all([
    db().problema.count({ where: { estado: "LISTO" } }),
    db().envio.count({ where: { asignacionId: null } }),
    ultimoEnvio({ asignacionId: null }),
    usuarioId
      ? db().envio.findMany({
          where: { usuarioId, veredicto: "ACEPTADO", problema: { estado: "LISTO" } },
          distinct: ["problemaId"],
          select: { problemaId: true },
        })
      : Promise.resolve(null),
  ]);

  return [
    {
      id: "practica",
      titulo: "Práctica libre",
      nota: "Abierto a cualquier cuenta",
      vacio: "Todavía no hay problemas publicados.",
      filas: [
        {
          slug: "juez",
          titulo: "Problemas del juez",
          href: "/problemas",
          desc: "Todos los problemas publicados en el juez virtual.",
          problemas: listos,
          envios: enviosPractica,
          ultimo: ultimoPractica,
          icono: icono(listos, misResueltos ? misResueltos.length : null),
        },
      ],
    },
  ];
}

export async function obtenerEstadisticas(): Promise<Estadisticas> {
  const [enviosTotales, problemasPublicados, miembros, conectados, reciente] = await Promise.all([
    db().envio.count(),
    db().problema.count({ where: { estado: "LISTO" } }),
    db().usuario.count({ where: { desactivadoEn: null } }),
    db().usuario.count({ where: { ultimoAccesoEn: { gte: new Date(Date.now() - 15 * 60 * 1000) } } }),
    db().usuario.findFirst({
      where: { desactivadoEn: null },
      orderBy: { creadoEn: "desc" },
      select: { handle: true, rating: true },
    }),
  ]);
  return { enviosTotales, problemasPublicados, miembros, conectados, miembroMasReciente: reciente };
}

/** El anuncio general más reciente (fijado primero): un hilo ANUNCIO sin ramo. */
export async function obtenerAviso(): Promise<Aviso | null> {
  const hilo = await db().hilo.findFirst({
    where: { tipo: "ANUNCIO", ramoId: null },
    orderBy: [{ fijado: "desc" }, { creadoEn: "desc" }],
    select: {
      id: true,
      mensajes: { where: { eliminadoEn: null }, orderBy: { creadoEn: "asc" }, take: 1, select: { cuerpo: true } },
    },
  });
  const mensaje = hilo?.mensajes[0];
  return hilo && mensaje ? { id: hilo.id, cuerpo: mensaje.cuerpo } : null;
}

// =============================================================================
// Juez virtual
// =============================================================================

/** Nulo cuando no existe, para que la página responda 404. */
async function o404<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof juez.ErrorJuez && e.status === 404) return null;
    throw e;
  }
}

/**
 * Todos los problemas del juez, el más nuevo primero. De paso pone al día la
 * copia local: crea la de los que se crearon directo en el juez y corrige el
 * estado de los que cambiaron, para que la portada los cuente bien.
 */
export async function obtenerProblemas(): Promise<ProblemaResumen[]> {
  const lista = (await juez.listarProblemas()).map(traducir.problemaResumen);

  const locales = await db().problema.findMany({
    where: { juezId: { in: lista.map((p) => p.id) } },
    select: { juezId: true, estado: true, titulo: true },
  });
  const porId = new Map(locales.map((l) => [l.juezId, l]));
  const nuevos = lista.filter((p) => !porId.has(p.id));
  const cambiados = lista.filter((p) => {
    const l = porId.get(p.id);
    return l && (l.estado !== estadoProblemaDb(p.estado) || l.titulo !== p.nombre);
  });

  await Promise.all([
    nuevos.length > 0 &&
      db().problema.createMany({
        data: nuevos.map((p) => ({
          juezId: p.id,
          slug: `p${p.id}`,
          titulo: p.nombre,
          estado: estadoProblemaDb(p.estado),
        })),
        skipDuplicates: true,
      }),
    ...cambiados.map((p) =>
      db().problema.update({
        where: { juezId: p.id },
        data: { estado: estadoProblemaDb(p.estado), titulo: p.nombre },
      }),
    ),
  ]);

  return lista;
}

export async function obtenerProblema(id: number): Promise<ProblemaDetalle | null> {
  const p = await o404(juez.verProblema(id));
  if (!p) return null;
  const detalle = traducir.problemaDetalle(p);
  // La copia local guarda el estado para poder contar sin llamar al juez.
  await db().problema.updateMany({
    where: { juezId: id, estado: { not: estadoProblemaDb(detalle.estado) } },
    data: { estado: estadoProblemaDb(detalle.estado), titulo: detalle.nombre },
  });
  return detalle;
}

/** Quién creó el problema en CodeUACh; nulo si se creó directo en el juez. */
export async function obtenerAutorProblema(juezId: number): Promise<string | null> {
  const p = await db().problema.findUnique({ where: { juezId }, select: { autorId: true } });
  return p?.autorId ?? null;
}

/** Los intentos de una persona en un problema, el más reciente primero. Los
 *  de los demás no salen del servidor. */
export async function obtenerIntentos(problemaJuezId: number, usuarioId: string): Promise<Intento[]> {
  return listarEnvios({ problemaJuezId, usuarioId });
}

/**
 * Los envíos más recientes de una persona en todos los problemas, y los
 * problemas para el formulario. Sin `usuarioId` (nadie ingresó) no hay
 * envíos: cada uno ve sólo los suyos.
 */
export async function obtenerEnvios(
  usuarioId: string | null,
): Promise<{ problemas: ProblemaResumen[]; intentos: Intento[] }> {
  const [problemas, intentos] = await Promise.all([
    obtenerProblemas(),
    usuarioId ? listarEnvios({ usuarioId }) : Promise.resolve([]),
  ]);
  return { problemas, intentos };
}

/** El resumen de la barra lateral a partir de los intentos de una persona. */
export function resumirIntentos(intentos: Intento[]): EstadoEnProblema | null {
  const juzgados = intentos.filter((i) => i.estado === "listo" && i.veredicto !== "ie");
  if (juzgados.length === 0) return null;
  const aceptados = juzgados.filter((i) => i.veredicto === "ac");
  const tiempos = aceptados.map((i) => i.tiempoMs).filter((t): t is number => t !== null);
  return {
    // Si alguna vez lo resolvió, eso es lo que cuenta; si no, el último veredicto.
    veredicto: aceptados.length > 0 ? "ac" : juzgados[0].veredicto,
    // Un error interno del juez no cuenta como intento.
    intentos: juzgados.length,
    mejorTiempoMs: tiempos.length > 0 ? Math.min(...tiempos) : null,
  };
}
