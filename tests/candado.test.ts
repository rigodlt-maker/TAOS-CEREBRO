// TAOS Nube · Planes en Segundo Cerebro: sin suscripción eres Gratis y SÍ guardas (ya no hay «solo lectura»); los avisos
// de límite de la base se traducen a palabras sencillas y se avisa (para el piloto) cuando alguien topa uno.
import assert from "node:assert/strict";
import { test } from "node:test";
import { conPlan } from "../lib/candado";

const AHORA = Date.parse("2026-12-02T12:00:00Z");

test("Gratis guarda; los límites de la base salen en palabras sencillas y se avisan; otros errores pasan igual", async () => {
  const topes: string[] = [];
  const llamadas: string[] = [];
  const repo = {
    async crearDocumento() { llamadas.push("crearDocumento"); return "d1"; },
    async guardarNota() { throw new Error("Error de base de datos: TAOS_LIMITE:notas"); },
    async reservarPregunta() { throw new Error("Error de base de datos: TAOS_LIMITE:preguntas_mes"); },
    async completarPregunta() { throw new Error("Error de base de datos: TAOS_ESPERA:preguntas"); },
    async editarDocumento() { throw new Error("TAOS_SOLO_LECTURA:documentos"); },
    async otro() { throw new Error("se cayó la red"); },
  };
  const r = conPlan(repo, async () => null, () => AHORA, (x) => void topes.push(x));
  assert.equal(await r.plan(), "gratis");
  assert.equal(await r.crearDocumento(), "d1");
  await assert.rejects(r.guardarNota(), /hasta 50 notas/);
  await assert.rejects(r.reservarPregunta(), (e: Error) => /5 preguntas al mes/.test(e.message) && /CURP, RFC/.test(e.message) && !/TAOS_/.test(e.message));
  await assert.rejects(r.completarPregunta(), (e: Error) => /^Espera unos segundos/.test(e.message));
  await assert.rejects(r.editarDocumento(), /fuera del plan Gratis: lo puedes ver y borrar/);
  await assert.rejects(r.otro(), /se cayó la red/);
  assert.deepEqual(llamadas, ["crearDocumento"]);
  assert.deepEqual(topes, ["notas", "preguntas_mes"]);
});

test("Pro: una sola consulta de la suscripción por petición", async () => {
  let consultas = 0;
  const r = conPlan({ async crearDocumento() { return "d"; } }, async () => (consultas++, { estado: "activa" as const, vence: null }), () => AHORA);
  await r.crearDocumento();
  assert.equal(await r.plan(), "pro");
  assert.equal(consultas, 1);
});
