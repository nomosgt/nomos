/** Diagnóstico Lumia via PostgREST puro (sem dependências — rápido no sandbox). */
import { readFileSync } from "fs";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/).filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
);
const BASE = env.NEXT_PUBLIC_SUPABASE_URL + "/rest/v1/";
const H = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY };
const get = async (q) => { const r = await fetch(BASE + q, { headers: H }); return r.ok ? r.json() : { ERRO: r.status, msg: (await r.text()).slice(0, 120) }; };
const UID = "e660480b-68c5-4c63-9a49-2dee633f8ce1";

const casos = await get(`client_cases?client_id=eq.${UID}&select=id,titulo,tese,status,etapa,visivel_cliente,potencial_estimado,valor_recuperado,proxima_acao,data_estimada_conclusao`);
console.log("CASOS:", JSON.stringify(casos, null, 1));
const ids = Array.isArray(casos) ? casos.map(c => c.id) : [];
if (ids.length) {
  const inList = `(${ids.join(",")})`;
  console.log("DOCS:", JSON.stringify(await get(`case_documents?case_id=in.${inList}&select=id,nome,categoria,visibilidade,arquivado`), null, 1));
  const ups = await get(`case_updates?case_id=in.${inList}&select=id,titulo,tipo,created_at&order=created_at.desc`);
  console.log("UPDATES:", Array.isArray(ups) ? ups.length : ups, JSON.stringify(Array.isArray(ups) ? ups.map(u => u.titulo) : []));
}
console.log("EMPRESA_DADOS:", JSON.stringify(await get(`empresa_dados?client_id=eq.${UID}&select=id,tipo,periodo,valor`)));
console.log("FINANCEIRO:", JSON.stringify(await get(`case_financeiro?client_id=eq.${UID}&select=id,tipo,valor,case_titulo`)));
console.log("PERFIL:", JSON.stringify(await get(`client_profiles?user_id=eq.${UID}&select=caixa_recuperado_total,status,empresa`)));
