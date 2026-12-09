// Del formato del juez (inglés, snake_case) al contrato de la interfaz
// (src/lib/tipos.ts). Si el juez cambia un campo, se arregla aquí y en ningún
// otro lado.

import type { EnvioApi, ProblemaApi, ProblemaResumenApi } from "./api";
import type { EstadoProblema, Intento, ProblemaDetalle, ProblemaResumen, Veredicto } from "../tipos";

const ESTADOS: Record<string, EstadoProblema> = {
  preparing: "preparando",
  ready: "listo",
  error: "error",
};

const VEREDICTOS: Record<string, Veredicto> = {
  AC: "ac",
  WA: "wa",
  TLE: "tle",
  RE: "re",
  CE: "ce",
  IE: "ie",
};

export function problemaResumen(p: ProblemaResumenApi): ProblemaResumen {
  return {
    id: p.id,
    nombre: p.name,
    lenguajes: p.languages,
    // Un estado que no conocemos se trata como error, no como listo.
    estado: ESTADOS[p.status] ?? "error",
    creadoEn: p.created_at,
  };
}

export function problemaDetalle(p: ProblemaApi): ProblemaDetalle {
  return {
    ...problemaResumen(p),
    enunciado: p.description,
    restricciones: p.constraints,
    ejemplos: p.examples.map((e) => ({ entrada: e.input, salida: e.output })),
    limiteTiempoMs: p.time_limit_ms,
    limiteMemoriaMb: p.memory_limit_mb,
    totalCasos: p.test_count,
    detalleEstado: p.status_detail,
  };
}

export function intento(e: EnvioApi): Intento {
  const estado = e.verdict === "QUEUED" ? "cola" : e.verdict === "RUNNING" ? "juzgando" : "listo";
  return {
    id: e.id,
    problemaId: e.problem_id,
    problema: null,
    usuario: null,
    lenguaje: e.language,
    estado,
    veredicto: estado === "listo" ? (VEREDICTOS[e.verdict] ?? "ie") : null,
    casosOk: e.passed_tests,
    casosTotales: e.total_tests,
    tiempoMs: e.time_ms,
    detalle: e.detail,
    enviadoEn: e.created_at,
  };
}
