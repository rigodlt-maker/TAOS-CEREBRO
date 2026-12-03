// TAOS Nube · Planes de Segundo Cerebro: reglas puras y, con TAOS_PG_URL, los límites reales (supabase/nube/planes.sql)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Client } from "pg";
import { estadoDeUso, LIMITES, MB_ARCHIVO } from "../lib/planes";

const SQL = readFileSync("supabase/nube/planes.sql", "utf8");

test("los números de la app son los de la base; aviso cuando queda el 10% (o 1 en topes chicos)", () => {
  for (const [recurso, gratis] of Object.entries(LIMITES.gratis)) {
    const linea = SQL.split("\n").find((l) => l.includes(`when '${recurso}' then`))!;
    const [, siPro, siGratis] = /case when pro then (\w+) else (\w+) end/.exec(linea)!;
    assert.equal(Number(siGratis), gratis, recurso);
    const pro = LIMITES.pro[recurso as keyof typeof LIMITES.pro];
    assert.equal(siPro === "null" ? null : Number(siPro), pro, recurso);
  }
  assert.equal(estadoDeUso("gratis", "documentos", 22).nivel, "ok");
  assert.equal(estadoDeUso("gratis", "documentos", 23).nivel, "cerca"); // quedan 2 (10% de 25)
  assert.equal(estadoDeUso("gratis", "preguntas_mes", 4).nivel, "cerca"); // queda 1
  assert.equal(estadoDeUso("gratis", "preguntas_mes", 5).nivel, "lleno");
  assert.equal(estadoDeUso("pro", "notas", 999).nivel, "ok");
  assert.deepEqual(MB_ARCHIVO, { gratis: 20, pro: 50 });
});

const PG = process.env.TAOS_PG_URL;
const A = "aaaaaaaa-0000-4000-8000-00000000000a";
test("Postgres: 25 documentos, 50 notas y 5 preguntas abiertas al mes en Gratis; las de datos no cuentan; 1 pregunta cada 5 s; Pro 500/100", { skip: PG ? false : "sin TAOS_PG_URL" }, async () => {
  const admin = new Client({ connectionString: PG });
  await admin.connect();
  const nombre = `taos_planes_cerebro_${process.pid}_${Date.now()}`;
  await admin.query(`create database ${nombre}`);
  const db = new Client({ connectionString: PG!.replace(/\/[^/]*$/, `/${nombre}`) });
  await db.connect();
  try {
    await db.query(`create schema auth; create table auth.users (id uuid primary key, email text);
      create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
      do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
      do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
      do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;
      create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      create table storage.objects (id serial primary key, bucket_id text, name text, owner uuid);
      create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
      insert into auth.users values ('${A}', 'a@demo.mx');
      -- suscripciones (en el servidor de Nube la crea el SQL de Administrador)
      create table public.suscripciones (user_id uuid primary key, estado text not null, producto text not null, token_huella text not null unique, token_compra text not null, vence timestamptz);`);
    await db.query(readFileSync("supabase/instalar.sql", "utf8"));
    await db.query(SQL);
    await db.query(SQL); // se puede correr dos veces
    const doc = (n: number) => db.query(`insert into public.documents (user_id, nombre) select $1, 'Doc ' || g from generate_series(1, $2) g`, [A, n]);
    const nota = (n: number) => db.query(`insert into public.notes (user_id, titulo) select $1, 'Nota ' || g from generate_series(1, $2) g`, [A, n]);
    // Las preguntas se fechan hacia atrás (más de 5 s) para probar el tope sin esperar; el freno se prueba aparte
    const atras = () => db.query(`update public.questions set created_at = created_at - interval '1 minute' where user_id = $1`, [A]);
    const pregunta = async (tipo = "abierta") => {
      await db.query(`insert into public.questions (user_id, pregunta, respuesta, tipo) values ($1, '¿dónde?', '', $2)`, [A, tipo]);
      await atras();
    };
    await doc(25);
    await assert.rejects(doc(1), /TAOS_LIMITE:documentos/);
    await nota(50);
    await assert.rejects(nota(1), /TAOS_LIMITE:notas/);
    for (let i = 0; i < 5; i++) await pregunta();
    await assert.rejects(pregunta(), /TAOS_LIMITE:preguntas_mes/);
    await pregunta("dato"); // tu CURP/RFC no cuenta
    // Freno contra el spam: dos preguntas seguidas, aunque sean de datos
    await db.query(`insert into public.questions (user_id, pregunta, respuesta, tipo) values ($1, 'curp', '', 'dato')`, [A]);
    await assert.rejects(db.query(`insert into public.questions (user_id, pregunta, respuesta, tipo) values ($1, 'rfc', '', 'dato')`, [A]), /TAOS_ESPERA:preguntas/);
    await atras();
    // Pro: hasta 500 documentos, notas sin límite, 100 preguntas
    await db.query(`insert into public.suscripciones values ($1, 'activa', 'taos_mensual', 'h', 't', now() + interval '30 days')`, [A]);
    await doc(10);
    await nota(10);
    await pregunta();
    // Deja de pagar: nada se borra; lo de más queda en solo lectura (los más antiguos sí se editan)
    await db.query(`update public.suscripciones set estado = 'vencida' where user_id = $1`, [A]);
    assert.equal((await db.query(`select count(*)::int n from public.documents where user_id = $1`, [A])).rows[0].n, 35);
    await db.query(`update public.documents set nombre = 'Primero' where id = (select id from public.documents where user_id = $1 order by created_at, id limit 1)`, [A]);
    await assert.rejects(db.query(`update public.documents set nombre = 'Último' where id = (select id from public.documents where user_id = $1 order by created_at desc, id desc limit 1)`, [A]), /TAOS_SOLO_LECTURA:documentos/);
    await db.query(`delete from public.documents where user_id = $1`, [A]); // borrar siempre se puede
    // Nadie puede llamar directo a las funciones de los límites
    assert.equal((await db.query(`select has_function_privilege('authenticated', 'public.taos_tope_cerebro(text, boolean)', 'execute') ok`)).rows[0].ok, false);
  } finally {
    await db.end();
    await admin.query(`drop database if exists ${nombre} with (force)`);
    await admin.end();
  }
});
