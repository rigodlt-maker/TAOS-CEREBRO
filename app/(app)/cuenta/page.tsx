import { ChevronRight, ClipboardCheck, FolderSync } from "lucide-react";
import { MisDatos } from "@/components/mis-datos";
import { TuPlan } from "@/components/plan-uso";
import Link from "next/link";
import { AvisosPush } from "@/components/avisos-push";
import { TamanoLetra } from "@/components/taos/tamano-letra";
import { BarraBuscar } from "@/components/taos/buscador";
import { FormularioContrasena } from "@/components/contrasena";
import { BotonAccion } from "@/components/formulario";
import { Titulo } from "@/components/taos/encabezado";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { releerDocumentos } from "@/lib/acciones";
import { correoActual } from "@/lib/sesion";
import { esNube } from "@/lib/modo";

export default async function Cuenta() {
  const correo = await correoActual();
  return (
    <div className="grid gap-4">
      <Titulo detalle={correo ?? undefined}>Cuenta</Titulo>
      <BarraBuscar />
      <Link href="/mis-documentos" className="flex min-h-18 items-center gap-4 rounded-2xl border bg-card px-4 py-3 active:bg-muted">
        <ClipboardCheck className="size-6 shrink-0 text-primary" />
        <span className="min-w-0 flex-1">
          <span className="block font-medium">Mis documentos</span>
          <span className="block truncate text-sm text-muted-foreground">Qué tienes, qué falta y cómo tramitarlo</span>
        </span>
        <ChevronRight className="size-5 text-muted-foreground" />
      </Link>
      <Link href="/cuenta/drive" className="flex min-h-18 items-center gap-4 rounded-2xl border bg-card px-4 py-3 active:bg-muted">
        <FolderSync className="size-6 shrink-0 text-primary" />
        <span className="min-w-0 flex-1">
          <span className="block font-medium">Conectar Google Drive</span>
          <span className="block truncate text-sm text-muted-foreground">Tu carpeta “05 CEREBRO” se refleja sola en la app</span>
        </span>
        <ChevronRight className="size-5 text-muted-foreground" />
      </Link>
      <Card id="releer" className="scroll-mt-24">
        <CardTitle className="mb-1">Volver a leer mis documentos</CardTitle>
        <CardDescription className="mb-4">
          Tao aprendió a leer mejor fechas, teléfonos y montos. Toca para mejorar las fichas de lo que ya subiste; lo que corregiste a mano no se toca.
        </CardDescription>
        <BotonAccion accion={releerDocumentos} variant="outline" size="default">
          Volver a leer
        </BotonAccion>
      </Card>
      <Card id="avisos" className="scroll-mt-24">
        <CardTitle className="mb-1">Notificaciones en el celular</CardTitle>
        <CardDescription className="mb-4">
          Avisos cuando se lee un documento nuevo de tu Drive y cuando algo está por vencer. Actívalas en cada celular o computadora donde las quieras.
        </CardDescription>
        <AvisosPush />
      </Card>
      <a href="/sugerencias" className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-primary/60 bg-card px-4 py-3 active:bg-muted">
        <span>
          <span className="block font-semibold">💬 Enviar una sugerencia</span>
          <span className="block text-xs text-muted-foreground">Ideas, fallas o mejoras: llegan directo al equipo de TAOS</span>
        </span>
        <span className="text-primary">›</span>
      </a>
      <Card id="pantalla" className="scroll-mt-24">
        <CardTitle className="mb-1">Pantalla</CardTitle>
        <CardDescription className="mb-4">Tamaño de la letra en este celular.</CardDescription>
        <TamanoLetra />
        <a href="/?recorrido=1" className="mt-3 flex min-h-11 items-center justify-center text-sm text-primary">
          Ver el tutorial otra vez
        </a>
        {/* Lo calcula scripts/integridad.cjs al publicar: sirve para soporte (pide captura de esta línea) */}
        {process.env.NEXT_PUBLIC_TAOS_MODIFICADA && !esNube() && (
          <p className="mt-1 text-center text-xs text-muted-foreground">
            {process.env.NEXT_PUBLIC_TAOS_MODIFICADA === "1" ? "Versión modificada · sin soporte de TAOS" : "Versión original de TAOS ✓"}
          </p>
        )}
      </Card>
      <TuPlan />
      <MisDatos />
      <Card id="contrasena" className="scroll-mt-24">
        <CardTitle className="mb-1">Contraseña</CardTitle>
        <CardDescription className="mb-4">Para entrar sin esperar el enlace por correo, también desde la app instalada.</CardDescription>
        <FormularioContrasena />
      </Card>
    </div>
  );
}
