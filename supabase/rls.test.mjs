// Prueba de aislamiento entre cuentas sobre Postgres real (PGlite, en memoria) con supabase/schema.sql.
// Simula el esquema auth de Supabase (auth.users, auth.uid()) y dos usuarios sintéticos.
// Uso: npm i @electric-sql/pglite (fuera del repo) y PGLITE=<ruta del módulo> node supabase/rls.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { PGlite } = await import(process.env.PGLITE || '@electric-sql/pglite');
const db = new PGlite();
const A = '11111111-1111-1111-1111-111111111111', B = '22222222-2222-2222-2222-222222222222';
await db.exec(`
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role anon nologin; create role authenticated nologin;
  grant usage on schema public, auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  insert into auth.users values ('${A}'), ('${B}');
`);
await db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
await db.exec(readFileSync(new URL('./verify.sql', import.meta.url), 'utf8'));
const payload = n => JSON.stringify({ app: 'training-engine', schema_version: 1, events: Array.from({ length: n }, (_, i) => ({ seq: i + 1 })) });
const as = async (uid, sql, params = []) => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid || ''}', false); set role ${uid ? 'authenticated' : 'anon'};`);
  try { return await db.query(sql, params); } finally { await db.exec('reset role'); }
};
const ins = (uid, n, extra = '') => as(uid, `insert into public.backups (app_version, schema_version, events_count, sets_count, payload${extra ? ', user_id' : ''}) values ('0.7.0', 1, $1, 0, $2${extra ? ", '" + extra + "'" : ''}) returning id, user_id`, [n, payload(n)]);

const a1 = (await ins(A, 3)).rows[0]; await ins(A, 5); await ins(B, 7);
assert.equal(a1.user_id, A, 'user_id se toma de la sesión');
assert.equal((await as(A, 'select * from public.backups')).rows.length, 2, 'A ve solo sus 2 copias');
assert.equal((await as(B, 'select * from public.backups')).rows.length, 1, 'B ve solo su copia');
assert.equal((await as(B, 'select * from public.backups where id = $1', [a1.id])).rows.length, 0, 'B no lee la copia de A por id');
await assert.rejects(ins(B, 1, A), /row-level security|violates/i, 'B no puede crear copias a nombre de A');
const del = await as(B, 'delete from public.backups where id = $1 returning id', [a1.id]);
assert.equal(del.rows.length, 0, 'B no borra copias de A');
await assert.rejects(as(A, "update public.backups set app_version = 'x' where id = $1", [a1.id]), /permission denied/i, 'nadie edita una copia: versiones inmutables');
await assert.rejects(as(null, 'select * from public.backups'), /permission denied/i, 'sin sesión no se lee nada');
await assert.rejects(as(A, "insert into public.backups (app_version, schema_version, events_count, sets_count, payload) values ('x',1,0,0,'{\"app\":\"otra\",\"events\":[]}')"), /payload_es_forza/, 'solo respaldos de FORZA');
assert.equal((await as(A, 'delete from public.backups where id = $1 returning id', [a1.id])).rows.length, 1, 'A puede borrar las suyas');
assert.equal((await as(A, 'select * from public.backups')).rows.length, 1);
// Cuota: cada cuenta conserva sus 50 copias más recientes, sin tocar las de otra cuenta.
for (let i = 0; i < 55; i++) await ins(A, 1);
assert.equal((await as(A, 'select * from public.backups')).rows.length, 50, 'A conserva 50 copias');
assert.equal((await as(B, 'select * from public.backups')).rows.length, 1, 'la poda de A no toca a B');
console.log('OK: aislamiento entre cuentas, sin edición, sin acceso anónimo, solo respaldos de FORZA, cuota de 50 por cuenta');
