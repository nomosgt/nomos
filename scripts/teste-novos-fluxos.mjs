/**
 * TESTE LOCAL — exclusão de cliente (e recriação com o mesmo e-mail)
 * + checklist de documentação do colaborador. Fixtures [TESTE], limpeza no fim.
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
import { createHash, randomBytes } from "crypto";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/).filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
);
const URL_SB = env.NEXT_PUBLIC_SUPABASE_URL;
const REF = URL_SB.replace("https://", "").split(".")[0];
const sr = createClient(URL_SB, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const BASE = "http://localhost:3000";
const R = [];
const ok = (nome, cond, det = "") => { R.push(!!cond); console.log((cond ? "PASS" : "FAIL") + " " + nome + (det ? " — " + det : "")); };

const EMAILS = { admin: "teste-admin2@arche-e2e.local", cliente: "teste-cliente2@arche-e2e.local" };
const SENHA = "TesteE2E#2026!x";
const limpar = async () => {
  const { data: us } = await sr.auth.admin.listUsers({ perPage: 200 });
  for (const u of us?.users ?? []) if (u.email?.endsWith("@arche-e2e.local")) await sr.auth.admin.deleteUser(u.id);
  await sr.from("parceiros_codigos").delete().like("nome", "[TESTE]%");
};
await limpar();

// fixtures
const mk = async (email) => (await sr.auth.admin.createUser({ email, password: SENHA, email_confirm: true })).data.user.id;
const admId = await mk(EMAILS.admin);
await sr.from("admin_profiles").insert({ user_id: admId, nome: "[TESTE] Admin 2", role: "admin" });
let cliId = await mk(EMAILS.cliente);
await sr.from("client_profiles").insert({ user_id: cliId, nome: "[TESTE] Cliente 2", empresa: "[TESTE] Empresa 2" });
const { data: caso } = await sr.from("client_cases").insert({ client_id: cliId, titulo: "[TESTE] Caso Checklist", etapa: 3, status: "em_andamento" }).select("id").single();
const { data: item } = await sr.from("case_checklist").insert({ case_id: caso.id, titulo: "[TESTE] Procuração e-CAC" }).select("id").single();
// colaborador com cookie forjado
const hash = createHash("sha1").update(randomBytes(20)).digest("hex");
const { data: colab } = await sr.from("parceiros_codigos").insert({ nome: "[TESTE] Colab 2", codigo: "ARC-TST2" + Math.floor(Math.random() * 99), ativo: true, cookie_hash: hash }).select("id").single();
await sr.from("parceiro_clientes").insert({ parceiro_id: colab.id, client_id: cliId });
// caso de outro cliente (não vinculado) p/ teste negativo
const { data: cli2 } = await sr.from("client_profiles").select("user_id").eq("user_id", cliId).single(); void cli2;
const outroId = await mk("teste-outro@arche-e2e.local");
await sr.from("client_profiles").insert({ user_id: outroId, nome: "[TESTE] Outro", empresa: "[TESTE] Outro" });
const { data: casoOutro } = await sr.from("client_cases").insert({ client_id: outroId, titulo: "[TESTE] Caso Alheio", etapa: 1 }).select("id").single();
const { data: itemAlheio } = await sr.from("case_checklist").insert({ case_id: casoOutro.id, titulo: "[TESTE] Item alheio" }).select("id").single();

// sessões
const anon = createClient(URL_SB, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const { data: s } = await anon.auth.signInWithPassword({ email: EMAILS.admin, password: SENHA });
const CK_ADM = `sb-${REF}-auth-token=${encodeURIComponent(JSON.stringify(s.session))}`;
const CK_COL = `ngt_parceiros=${hash}`;
const http = async (method, path, { cookie, json } = {}) => {
  const r = await fetch(BASE + path, { method, redirect: "manual", headers: { ...(cookie ? { cookie } : {}), ...(json ? { "Content-Type": "application/json" } : {}) }, body: json ? JSON.stringify(json) : undefined });
  let data = null; try { data = await r.json(); } catch { /* html */ }
  return { status: r.status, data };
};

// ===== CHECKLIST DO COLABORADOR =====
const g = await http("GET", "/api/parceiros/checklist", { cookie: CK_COL });
ok("colab vê checklist do seu cliente", g.status === 200 && (g.data?.itens || []).some((i) => i.id === item.id), `qtde=${g.data?.itens?.length}`);
ok("checklist NÃO vaza caso alheio", !(g.data?.itens || []).some((i) => i.id === itemAlheio.id));
const p1 = await http("PATCH", "/api/parceiros/checklist", { cookie: CK_COL, json: { id: item.id, concluido: true } });
ok("colab marca documento em mãos", p1.status === 200);
const { data: dbItem } = await sr.from("case_checklist").select("concluido, concluido_em").eq("id", item.id).single();
ok("banco reflete concluído + timestamp", dbItem?.concluido === true && !!dbItem?.concluido_em);
const p2 = await http("PATCH", "/api/parceiros/checklist", { cookie: CK_COL, json: { id: itemAlheio.id, concluido: true } });
ok("colab barrado em item alheio (404)", p2.status === 404, "status=" + p2.status);
const p3 = await http("PATCH", "/api/parceiros/checklist", { json: { id: item.id, concluido: false } });
ok("sem cookie → 401", p3.status === 401, "status=" + p3.status);

// ===== EXCLUSÃO DE CLIENTE =====
const d0 = await http("DELETE", `/api/admin/clientes?user_id=${cliId}`);
ok("DELETE sem sessão → 401", d0.status === 401, "status=" + d0.status);
const d1 = await http("DELETE", `/api/admin/clientes?user_id=${cliId}`, { cookie: CK_ADM });
ok("admin exclui cliente", d1.status === 200 && d1.data?.ok, JSON.stringify(d1.data));
const { data: profGone } = await sr.from("client_profiles").select("user_id").eq("user_id", cliId).maybeSingle();
const { data: casoGone } = await sr.from("client_cases").select("id").eq("id", caso.id).maybeSingle();
ok("perfil e caso caíram em cascata", !profGone && !casoGone);
// A QUEIXA ORIGINAL: recriar com o MESMO e-mail
const re = await http("POST", "/api/admin/clientes", { cookie: CK_ADM, json: { nome: "[TESTE] Cliente 2 Recriado", email: EMAILS.cliente, empresa: "[TESTE] Empresa 2" } });
ok("recriar cliente com MESMO e-mail funciona", re.status === 200 && !!re.data?.temp_password, "status=" + re.status);
cliId = re.data?.user_id || cliId;
const d2 = await http("DELETE", `/api/admin/clientes?user_id=${admId}`, { cookie: CK_ADM });
ok("autoexclusão barrada (422)", d2.status === 422, "status=" + d2.status);
const d3 = await http("DELETE", `/api/admin/clientes?user_id=00000000-0000-4000-8000-000000000000`, { cookie: CK_ADM });
ok("uuid inexistente → 404", d3.status === 404, "status=" + d3.status);

// ===== LIMPEZA =====
await limpar();
const { data: resto } = await sr.from("client_profiles").select("user_id").like("nome", "[TESTE]%");
ok("limpeza total — zero resíduo", (resto ?? []).length === 0);

console.log(`\n=== RESULTADO: ${R.filter(Boolean).length} PASS · ${R.filter((x) => !x).length} FAIL de ${R.length} ===`);
process.exit(R.every(Boolean) ? 0 : 1);
