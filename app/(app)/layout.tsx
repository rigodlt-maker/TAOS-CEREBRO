import { Suspense } from "react";
import { AvisoSuscripcion } from "@/components/aviso-suscripcion";
import { AvisoUso } from "@/components/plan-uso";
import { redirect } from "next/navigation";
import { estadoBD } from "@/lib/configuracion";
import { Actualizacion } from "@/components/taos/actualizacion";
import Link from "next/link";
import { Chat } from "@/components/chat";
import { Navegacion } from "@/components/navegacion";
import { Encabezado } from "@/components/taos/encabezado";
import { Recorrido, type Paso } from "@/components/taos/recorrido";
import { Campana } from "@/components/taos/campana";
import { BuscadorApp } from "@/components/buscador-app";
import { BotonTao } from "@/components/taos/tao";
import { obtenerRepo } from "@/lib/sesion";

export const dynamic = "force-dynamic";

// Recorrido de bienvenida (sale una sola vez)
const RECORRIDO: Paso[] = [
  { icono: "🧠", titulo: "Bienvenido a Segundo Cerebro", texto: "Tus papeles importantes, siempre a la mano. Te enseño lo básico en 1 minuto." },
  { icono: "📤", titulo: "Sube tus papeles", texto: "Un PDF o una foto: la app lo lee, lo acomoda y guarda sus datos.", donde: "flotante" },
  { icono: "🎙️", titulo: "Pregunta como a un amigo", texto: "“Pásame mi INE”, “¿cuándo vence mi seguro?”. Te da el dato y de dónde sale.", donde: "tao" },
  { icono: "⏰", titulo: "Lo que vence", texto: "Lo que está por caducar, para renovarlo a tiempo.", donde: "/indice" },
  { icono: "🔍", titulo: "¿No encuentras algo?", texto: "Toca la lupa y escribe lo que buscas: “vence”, “subir”, “Drive”… Te llevo directo a esa pantalla.", donde: "buscar" },
  { icono: "🔔", titulo: "Tus avisos", texto: "Aquí quedan los avisos que te manda la app, por si se te pasó alguno. El numerito te dice cuántos no has visto.", donde: "campana" },
  { icono: "⚙️", titulo: "Tu cuenta", texto: "Conecta Google Drive, revisa Mis documentos y activa los avisos.", donde: "/cuenta" },
];

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  // Primera vez (o tras una actualización): primero se crean las tablas en Supabase
  const bd = await estadoBD();
  if (bd.primeraVez) redirect("/configurar");
  const repo = await obtenerRepo();
  return (
    <div className="mx-auto max-w-2xl px-4 pb-[calc(10rem+env(safe-area-inset-bottom))]">
      <Encabezado
        nombre="Segundo Cerebro"
        derecha={
          <div className="flex items-center gap-2">
            <BuscadorApp />
            <Campana ajustes="/cuenta" />
            <BotonTao>
              <Chat escucharBuscador />
            </BotonTao>
          </div>
        }
      />
      {repo.modo === "demo" && !process.env.OCULTAR_AVISO_DEMO && (
        <p className="mb-4 rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          <strong className="text-foreground">Modo demostración:</strong> estás viendo documentos de ejemplo.
        </p>
      )}
      {bd.pendientes.length > 0 && (
        <Link href="/configurar" className="mb-4 flex min-h-12 items-center justify-between gap-3 rounded-2xl border border-primary/60 bg-card px-4 py-3 text-sm active:bg-muted">
          <span>🛠️ Tu app se actualizó: falta 1 minuto en tu base de datos. Toca aquí.</span>
          <span className="text-primary">›</span>
        </Link>
      )}
      <Actualizacion repo="taos-cerebro" />
      <AvisoSuscripcion />
      <AvisoUso />
      <main>{children}</main>
      <Suspense>
        <Recorrido pasos={RECORRIDO} />
      </Suspense>
      <Navegacion />
    </div>
  );
}
