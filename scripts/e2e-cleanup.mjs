/** Limpeza TOTAL da bateria E2E: contas fictícias + todo dado [TESTE], com varredura de resíduo. */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter((l) => l.includes("=") && !l.trim().startsWith("#")).map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]));
const sr = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const ids = JSON.parse(readFileSync(new URL("./e2e-ids.json", import.meta.url), "utf8"));

async function del(t, col, val) {
  const { error, count } = await sr.from(t).delete({ count: "exact" }).eq(col, val);
  console.log(`del ${t}.${col}:`, error ? "ERR " + error.message.slice(0, 50) : (count ?? 0));
}
async function delLike(t, col) {
  const { error, count } = await sr.from(t).delete({ count: "exact" }).ilike(col, "[TESTE]%");
  console.log(`del ${t} LIKE [TESTE]:`, error ? "ERR " + error.message.slice(0, 50) : (count ?? 0));
}

// filhos sem cascade primeiro
await delLike("atividades", "titulo");
await delLike("analises", "titulo");
await delLike("case_financeiro", "descricao");
await delLike("reunioes", "titulo");
await delLike("indicacoes", "empresa");
await delLike("horas_estimativas", "titulo");
await sr.from("notificacoes").delete().ilike("titulo", "%[TESTE]%");
await del("parceiro_clientes", "parceiro_id", ids.colabId);
await del("parceiros_codigos", "id", ids.colabId);
// contas (cascade: profiles → casos → updates/docs/aprovações/checklist/etapas/tokens/mensagens)
for (const papel of ["admin", "cliente"]) {
  const r = await sr.auth.admin.deleteUser(ids[papel]);
  console.log("deleteUser", papel + ":", r.error ? "ERR " + r.error.message : "OK");
}

// varredura de resíduo em TODAS as mesas relevantes
console.log("\n== VARREDURA DE RESÍDUO ==");
const checks = [
  ["client_profiles", "nome"], ["admin_profiles", "nome"], ["parceiros_codigos", "nome"],
  ["client_cases", "titulo"], ["atividades", "titulo"], ["analises", "titulo"],
  ["client_aprovacoes", "titulo"], ["case_updates", "titulo"], ["case_messages", "conteudo"],
  ["case_financeiro", "descricao"], ["horas_estimativas", "titulo"], ["reunioes", "titulo"],
  ["indicacoes", "empresa"], ["case_checklist", "titulo"], ["notificacoes", "titulo"],
];
let residuo = 0;
for (const [t, c] of checks) {
  const { data, error } = await sr.from(t).select(c).ilike(c, "%[TESTE]%").limit(3);
  const n = error ? -1 : (data?.length ?? 0);
  if (n > 0) { residuo += n; console.log("RESÍDUO em", t, ":", JSON.stringify(data)); }
}
const { data: u1 } = await sr.auth.admin.getUserById(ids.admin);
const { data: u2 } = await sr.auth.admin.getUserById(ids.cliente);
console.log("contas de teste removidas:", !u1?.user && !u2?.user ? "SIM" : "NÃO!");
console.log(residuo === 0 ? "\nLIMPEZA TOTAL — zero resíduo [TESTE] no banco." : "\nATENÇÃO: resíduos acima.");
