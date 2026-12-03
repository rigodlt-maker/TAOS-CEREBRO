import { revalidatePath } from "next/cache";
import { mismaClave, repoDelDueno } from "@/lib/cron";
import { claveDelEncabezado, duenoDeClave } from "@/lib/claves-script";
import type { Repo } from "@/lib/datos/repo";
import { repoSupabase } from "@/lib/datos/supabase";
import { esNube } from "@/lib/modo";
import { puedeEscribir } from "@/lib/suscripcion";
import { suscripcionDe } from "@/lib/suscripcion-servidor";
import { clienteAdmin } from "@/lib/supabase/admin";
import { guardarContenido, sincronizarLista, type ArchivoDrive, type ContenidoDrive } from "@/lib/drive";
import { claveDrive } from "@/lib/script-drive";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// El script de Drive manda "Authorization: Bearer <clave>"
function autorizado(req: Request) {
  const clave = claveDrive();
  return !!clave && clave.length >= 12 && mismaClave(req.headers.get("authorization"), `Bearer ${clave}`);
}

// Nube F1: ¿de quién es este envío? Propia: la clave única → el dueño. Nube: la clave de cada persona → su user_id.
class SinSuscripcion extends Error {}

async function repoDelEnvio(req: Request): Promise<Repo | null> {
  if (!esNube()) return autorizado(req) ? repoDelDueno() : null;
  const usuario = await duenoDeClave(clienteAdmin(), "drive", claveDelEncabezado(req));
  if (!usuario) return null;
  // Nube F4: sin suscripción vigente el script ya no registra nada (solo lectura); contesta 402 para que no reintente
  if (!puedeEscribir(await suscripcionDe(clienteAdmin(), usuario))) throw new SinSuscripcion();
  return repoSupabase(clienteAdmin(), usuario);
}

const archivo = (a: Partial<ArchivoDrive> | undefined): ArchivoDrive | null =>
  a && typeof a.id === "string" && typeof a.nombre === "string" && !Number.isNaN(Date.parse(String(a.actualizado)))
    ? { id: a.id.slice(0, 200), nombre: a.nombre.slice(0, 300), mime: String(a.mime ?? "").slice(0, 120), actualizado: String(a.actualizado), url: String(a.url ?? "").slice(0, 500), carpeta: String(a.carpeta ?? "").slice(0, 300) }
    : null;

// Prueba de conexión desde el script
export async function GET(req: Request) {
  if (!esNube() && !claveDrive()) return Response.json({ ok: false, error: "Falta SUPABASE_SECRET_KEY en Vercel" }, { status: 500 });
  // La clave sirve aunque la suscripción no esté activa (eso se avisa al mandar datos)
  const valida = esNube() ? !!(await repoDelEnvio(req).catch((e) => (e instanceof SinSuscripcion ? true : null))) : autorizado(req);
  if (!valida) return Response.json({ ok: false, error: "La clave no coincide" }, { status: 401 });
  return Response.json({ ok: true, mensaje: "Conexión lista" });
}

export async function POST(req: Request) {
  let repoEnvio: Repo | null = null;
  try {
    repoEnvio = await repoDelEnvio(req);
  } catch (e) {
    if (e instanceof SinSuscripcion) return Response.json({ ok: false, error: "Sincronizar con Google Drive es de TAOS Pro: con el plan Gratis no se registra nada nuevo." }, { status: 402 });
  }
  if (!repoEnvio) return Response.json({ ok: false, error: "La clave no coincide" }, { status: 401 });
  const cuerpo = (await req.json().catch(() => null)) as { accion?: string; archivos?: Partial<ArchivoDrive>[]; total?: number; archivo?: Partial<ContenidoDrive> } | null;
  try {
    const repo = repoEnvio;
    if (cuerpo?.accion === "lista") {
      const recibidos = Array.isArray(cuerpo.archivos) ? cuerpo.archivos : [];
      const archivos = recibidos.slice(0, 2000).map(archivo).filter((a): a is ArchivoDrive => !!a);
      // Una carpeta vacía (o mal encontrada) nunca borra tus documentos
      if (!archivos.length) return Response.json({ ok: true, pedir: [], pendientes: 0, vinculados: 0, borrados: 0, bajasPausadas: 0 });
      // Solo una lista completa puede quitar documentos: sin recortes, sin archivos inválidos y con el total que dice el script
      const completa = archivos.length === recibidos.length && (cuerpo.total === undefined || cuerpo.total === recibidos.length);
      const r = await sincronizarLista(repo, archivos, 15, completa);
      revalidatePath("/", "layout");
      return Response.json({ ok: true, ...r });
    }
    if (cuerpo?.accion === "contenido") {
      const a = archivo(cuerpo.archivo);
      if (!a) return Response.json({ ok: false, error: "Archivo incompleto" }, { status: 400 });
      const texto = String(cuerpo.archivo?.texto ?? "");
      // Si Google o este paso cortaron el texto, se avisa como lectura parcial (S18-T)
      const recortado = cuerpo.archivo?.recortado === true || texto.length > 1_000_000;
      const mensaje = await guardarContenido(repo, { ...a, texto: texto.slice(0, 1_000_000), recortado, error: String(cuerpo.archivo?.error ?? "") || undefined });
      revalidatePath("/", "layout");
      return Response.json({ ok: true, mensaje });
    }
    return Response.json({ ok: false, error: "Acción desconocida" }, { status: 400 });
  } catch (e) {
    console.error("Drive:", e);
    return Response.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
