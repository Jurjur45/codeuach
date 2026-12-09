// Quién está usando la página.
//
// Supabase Auth guarda la cuenta (correo y contraseña); nuestra tabla
// `usuarios` guarda el perfil (handle, rating, rol) con el mismo id. El perfil
// se crea al registrarse, y si por algo falta, al primer ingreso.

import "server-only";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { cache } from "react";
import { Prisma } from "@/generated/prisma/client";
import type { RolGlobal } from "@/generated/prisma/enums";
import { db } from "./db";
import { configSupabase } from "./supabase/config";
import { supabaseServidor } from "./supabase/servidor";

export type UsuarioActual = {
  id: string;
  correo: string;
  handle: string;
  rating: number;
  rol: RolGlobal;
};

/** Letras, números, punto, guion y guion bajo; de 3 a 20 caracteres. */
export const FORMATO_HANDLE = /^[A-Za-z0-9_.-]{3,20}$/;

const columnas = { id: true, correo: true, handle: true, rating: true, rol: true } as const;

/** ¿Ya hay alguien con ese handle? Sin distinguir mayúsculas: «Ana» y «ana» chocan. */
export async function handleOcupado(handle: string) {
  const u = await db().usuario.findFirst({
    where: { handle: { equals: handle, mode: "insensitive" } },
    select: { id: true },
  });
  return u !== null;
}

/** Un handle libre a partir del pedido (o del correo), agregando números si choca. */
async function handleLibre(deseado: string | undefined, correo: string) {
  const base =
    (deseado && FORMATO_HANDLE.test(deseado) ? deseado : correo.split("@")[0])
      .replace(/[^A-Za-z0-9_.-]/g, "")
      .slice(0, 16) || "usuario";
  const relleno = base.length < 3 ? base.padEnd(3, "0") : base;
  if (!(await handleOcupado(relleno))) return relleno;
  for (let i = 0; i < 20; i++) {
    const otro = `${relleno}${Math.floor(1000 + Math.random() * 9000)}`;
    if (!(await handleOcupado(otro))) return otro;
  }
  return `${relleno}${Date.now()}`.slice(0, 20);
}

/**
 * Crea la fila de `usuarios` para una cuenta de Supabase. Si ya existe (dos
 * pedidos a la vez), devuelve la que hay.
 */
export async function crearPerfil(id: string, correo: string, handleDeseado?: string): Promise<UsuarioActual> {
  const existente = await db().usuario.findUnique({ where: { id }, select: columnas });
  if (existente) return existente;

  const handle = await handleLibre(handleDeseado, correo);
  try {
    return await db().usuario.create({
      data: { id, correo, handle, nombre: handle },
      select: columnas,
    });
  } catch (e) {
    // P2002: otra petición creó el mismo perfil, o tomó ese handle, recién.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const ahora = await db().usuario.findUnique({ where: { id }, select: columnas });
      if (ahora) return ahora;
      return db().usuario.create({
        data: { id, correo, handle: await handleLibre(undefined, correo), nombre: handle },
        select: columnas,
      });
    }
    throw e;
  }
}

/**
 * El usuario de esta petición, o nulo si nadie ingresó. `cache` hace que se
 * consulte una sola vez aunque la pidan la cabecera, la página y la barra.
 */
export const usuarioActual = cache(async (): Promise<UsuarioActual | null> => {
  if (!configSupabase()) return null;

  const supabase = await supabaseServidor();
  // getClaims verifica la firma del token; nunca confiar en getSession() aquí.
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  const id = claims.sub;

  // Marca la actividad para «conectados ahora», a lo más una vez cada 5
  // minutos y después de responder, para no frenar la página.
  after(() =>
    db()
      .usuario.updateMany({
        where: { id, OR: [{ ultimoAccesoEn: null }, { ultimoAccesoEn: { lt: new Date(Date.now() - 5 * 60 * 1000) } }] },
        data: { ultimoAccesoEn: new Date() },
      })
      .catch((e) => console.error("No se pudo marcar el último acceso", e)),
  );

  const perfil = await db().usuario.findUnique({ where: { id }, select: columnas });
  if (perfil) return perfil;

  const deseado = (claims.user_metadata as { handle?: unknown } | undefined)?.handle;
  return crearPerfil(id, claims.email ?? "", typeof deseado === "string" ? deseado : undefined);
});

/** Para páginas que no tienen sentido sin sesión: manda a /ingresar y vuelve. */
export async function requerirUsuario(volver: string): Promise<UsuarioActual> {
  const u = await usuarioActual();
  if (!u) redirect(`/ingresar?volver=${encodeURIComponent(volver)}`);
  return u;
}
