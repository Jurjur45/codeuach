import type { EstadoProblema as Estado } from "@/lib/tipos";

const TEXTO: Record<Estado, string> = {
  listo: "listo",
  preparando: "preparando…",
  error: "error",
};

/** Si el problema ya recibe envíos, se está preparando o falló al crearse. */
export default function EstadoProblema({ estado }: { estado: Estado }) {
  return <span className={`estado-problema estado-problema--${estado}`}>{TEXTO[estado]}</span>;
}
