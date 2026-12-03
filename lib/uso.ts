// TAOS Nube · Cuánto llevas usado de tu plan en Segundo Cerebro (para avisar ANTES de chocar). Con tu sesión y tu id.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Recurso } from "./planes";

// Inicio del mes en la hora de CDMX (UTC−6, sin horario de verano), igual que el límite de la base
export function inicioDelMesMx(ahora = new Date()): string {
  const [a, m] = ahora.toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" }).split("-");
  return `${a}-${m}-01T00:00:00-06:00`;
}

export async function usoCerebro(db: SupabaseClient, usuario: string, ahora = new Date()): Promise<Record<Recurso, number>> {
  const base = (tabla: string) => db.from(tabla).select("id", { count: "exact", head: true }).eq("user_id", usuario);
  const [d, n, p] = await Promise.all([
    base("documents"),
    base("notes"),
    // Solo las preguntas abiertas del mes cuentan (las de tus datos, no)
    base("questions").eq("tipo", "abierta").gte("created_at", inicioDelMesMx(ahora)),
  ]);
  return { documentos: d.count ?? 0, notas: n.count ?? 0, preguntas_mes: p.count ?? 0 };
}
