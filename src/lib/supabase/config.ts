// Los datos públicos del proyecto de Supabase. Llevan NEXT_PUBLIC_ porque el
// login los necesita, y son seguros de exponer: la clave publicable no da
// acceso a ninguna tabla (todas tienen RLS sin políticas, ver
// docs/modelo-de-datos.md). La clave secreta no se usa en este proyecto.

export function configSupabase(): { url: string; clave: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const clave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return url && clave ? { url, clave } : null;
}
