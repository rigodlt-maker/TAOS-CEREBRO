// TAOS Nube · Planes Gratis y Pro de Segundo Cerebro (freemium aprobado por Rigo). Reglas puras, sin red.
// Los límites con número los hace cumplir la base de datos (supabase/nube/planes.sql); aquí están los mismos números
// para explicarlos en pantalla. Ya no existe el «solo lectura» por no pagar.
import { puedeEscribir, type Suscripcion } from "./suscripcion";

export type Plan = "gratis" | "pro";
export const planDe = (s: Suscripcion | null, ahora = Date.now()): Plan => (puedeEscribir(s, ahora) ? "pro" : "gratis");

// Mismos números que public.taos_tope_cerebro() en supabase/nube/planes.sql (una prueba revisa que coincidan)
export const LIMITES = {
  gratis: { documentos: 25, notas: 50, preguntas_mes: 5 },
  pro: { documentos: 500, notas: null, preguntas_mes: 100 },
} as const satisfies Record<Plan, Record<string, number | null>>;
export type Recurso = keyof typeof LIMITES.gratis;

// Tamaño máximo de cada archivo que subes (MB)
export const MB_ARCHIVO: Record<Plan, number> = { gratis: 20, pro: 50 };

export const FRASES: Record<Recurso, string> = {
  documentos: "En Gratis guardas hasta 25 documentos (Pro: 500).",
  notas: "En Gratis guardas hasta 50 notas (Pro: sin límite).",
  preguntas_mes: "En Gratis le haces a Tao 5 preguntas al mes (Pro: 100). Las de tus datos (CURP, RFC…) no cuentan. Se reinicia el día 1.",
};

export const NOMBRE_RECURSO: Record<Recurso, [string, string]> = {
  documentos: ["documento", "documentos"],
  notas: ["nota", "notas"],
  preguntas_mes: ["pregunta a Tao este mes", "preguntas a Tao este mes"],
};

export const FUNCIONES_PRO = {
  drive: "Sincronización con Google Drive",
  vencimientos: "Avisos de vencimiento (INE, pasaporte, seguros, garantías)",
} as const;
export type FuncionPro = keyof typeof FUNCIONES_PRO;

// Métodos del repositorio que solo Pro puede usar (por ahora ninguno: lo Pro de Cerebro son procesos automáticos)
export const METODOS_PRO: Record<string, FuncionPro> = {};

export function mensajeFuncionPro(f: FuncionPro): string {
  return `🔒 Pro · ${FUNCIONES_PRO[f]}. Pruébalo 7 días gratis para usarlo.`;
}

// Aviso de la base de datos → palabras sencillas
export function mensajeDeLimite(texto: string): string | null {
  if (/TAOS_ESPERA:preguntas/.test(texto)) return "Espera unos segundos entre una pregunta y otra.";
  const m = /TAOS_(LIMITE|SOLO_LECTURA):(\w+)/.exec(texto);
  if (!m) return null;
  const recurso = m[2] as Recurso;
  const frase = FRASES[recurso] ?? "Llegaste al límite de tu plan.";
  if (m[1] === "SOLO_LECTURA") return `🔒 Esto quedó fuera del plan Gratis: lo puedes ver y borrar, pero no cambiar. ${frase}`;
  return `🔒 Llegaste al límite. ${frase} Puedes probar Pro 7 días gratis en Cuenta › Tu plan.`;
}

export type NivelUso = "ok" | "cerca" | "lleno";
export function estadoDeUso(plan: Plan, recurso: Recurso, usados: number): { tope: number | null; quedan: number | null; nivel: NivelUso } {
  const tope = LIMITES[plan][recurso];
  if (tope === null) return { tope, quedan: null, nivel: "ok" };
  const quedan = Math.max(0, tope - usados);
  const nivel: NivelUso = quedan === 0 ? "lleno" : quedan <= Math.max(1, Math.floor(tope * 0.1)) ? "cerca" : "ok";
  return { tope, quedan, nivel };
}
