/**
 * RETEST — atribuição (PATCH real) + fluxos novos do Deadline por colaborador
 * (Adiar = PATCH prazo; Concluir = PATCH status) contra fixtures [TESTE] vivas.
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/).filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
);
const URL_SB = env.NEXT_PUBLIC_SUPABASE_URL;
const REF = URL_SB.replace("https://", "").split(".")[0];
const BASE = "http://localhost:3000";
const sr = createClient(URL_SB, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const anon = createClient(URL_SB, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const { data: s, error } = await anon.auth.signInWithPassword({ email: "teste-admin@arche-e2e.local", password: "TesteE2E#2026!x" });
if (error) { console.log("FAIL login admin:", error.message); process.exit(1); }
const CK = `sb-${REF}-auth-token=${encodeURIComponent(JSON.stringify(s.session))}`;

async function http(method, path, json) {
  const r = await fetch(BASE + path, {
    method, redirect: "manual",
    headers: { cookie: CK, ...(json ? { "Content-Type": "application/json" } : {}) },
    body: json ? JSON.stringify(json) : undefined,
  });
  let data = null; try { data = await r.json(); } catch { /* html */ }
  return { status: r.status, data };
}
const ok = (nome, cond, det = "") => console.log((cond ? "PASS" : "FAIL") + " " + nome + (det ? " — " + det : ""));

// fixtures vivas
const { data: colab } = await sr.from("parceiros_codigos").select("id").like("nome", "[TESTE]%").limit(1).maybeSingle();
const { data: cli } = await sr.from("client_profiles").select("user_id").eq("nome", "[TESTE] Cliente").maybeSingle();
const { data: atv } = await sr.from("atividades").select("id,status").like("titulo", "[TESTE]%").limit(1).maybeSingle();
if (!colab || !cli || !atv) { console.log("FAIL fixtures ausentes", JSON.stringify({ colab, cli, atv })); process.exit(1); }

// 1) atribuição — método real (PATCH)
const vin = await http("PATCH", "/api/admin/parceiros/tarefas", { parceiro_id: colab.id, client_ids: [cli.user_id] });
ok("atribuir cliente ao colaborador (PATCH real)", vin.status === 200, "status=" + vin.status);

// 2) fontes do bloco Deadlines por colaborador
const ga = await http("GET", "/api/admin/atividades");
ok("GET /api/admin/atividades (fonte do bloco)", ga.status === 200 && Array.isArray(ga.data?.atividades), "qtde=" + (ga.data?.atividades?.length ?? "—"));
const go = await http("GET", "/api/admin/opcoes");
ok("GET /api/admin/opcoes (colaboradores p/ grupos)", go.status === 200 && (go.data?.colaboradores || []).some((c) => c.nome?.startsWith("[TESTE]")));

// 3) Adiar = PATCH prazo
const novoPrazo = new Date(Date.now() + 3 * 86400000).toISOString();
const ad = await http("PATCH", "/api/admin/atividades", { id: atv.id, prazo: novoPrazo });
ok("Adiar (PATCH prazo)", ad.status === 200, "status=" + ad.status);

// 4) Concluir = PATCH status
const cc = await http("PATCH", "/api/admin/atividades", { id: atv.id, status: "concluida" });
ok("Concluir (PATCH status)", cc.status === 200, "status=" + cc.status);

// 5) conferência no banco
const { data: fim } = await sr.from("atividades").select("status,prazo").eq("id", atv.id).single();
ok("banco reflete concluída + prazo novo", fim?.status === "concluida" && fim?.prazo?.slice(0, 10) === novoPrazo.slice(0, 10), JSON.stringify(fim));
