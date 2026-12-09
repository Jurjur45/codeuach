// El navegador consulta aquí el estado de un envío mientras se juzga (cada
// ~1 s, como pide el contrato). Esta ruta le pregunta al juez con la API key y
// la cuenta de servicio, y cuando hay novedades las copia a nuestra base: el
// navegador nunca habla con el juez directamente.
//
// Sólo responde a quien hizo el envío: cada uno ve sólo los suyos, y el
// detalle de un error de compilación incluye líneas del código.

import { NextResponse } from "next/server";
import { usuarioActual } from "@/lib/auth";
import { db } from "@/lib/db";
import { ErrorJuez, verEnvio } from "@/lib/juez/api";
import { intento } from "@/lib/juez/traducir";
import { guardarResultado } from "@/lib/sincronizar";

export async function GET(_req: Request, { params }: RouteContext<"/api/envios/[id]">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Id de envío inválido." }, { status: 400 });
  }

  const usuario = await usuarioActual();
  if (!usuario) return NextResponse.json({ error: "Sin sesión." }, { status: 401 });

  // Un envío ajeno responde igual que uno que no existe: no se revela nada.
  const propio = await db().envio.findFirst({ where: { juezId: id, usuarioId: usuario.id }, select: { id: true } });
  if (!propio) return NextResponse.json({ error: "No existe ese envío." }, { status: 404 });

  try {
    const i = intento(await verEnvio(id));
    if (i.estado !== "cola") await guardarResultado(i);
    return NextResponse.json(i);
  } catch (e) {
    if (!(e instanceof ErrorJuez)) throw e;
    // Un 401 aquí es de configuración (key o cuenta), no del visitante.
    return NextResponse.json({ error: e.message }, { status: e.status === 401 ? 500 : e.status });
  }
}
