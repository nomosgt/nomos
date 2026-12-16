/** TESTE — status editável do cliente. Fixtures [TESTE-S], limpeza no fim. */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/).filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
);
const URL_SB = env.NEXT_PUBLIC_SUPABASE_URL;
const REF = URL_SB.replace("https://", "").split(".")[0];
const sr = createClient(URL_SB, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const BASE = "http://localhost:3000";
const R = []; const ok = (n, c, d = "") => { R.push(!!c); console.log((c ? "PASS" : "FAIL") + " " + n + (d ? " — " + d : "")); };

const limpar = async () => {
  const { data: us } = await sr.auth.admin.listUsers({ perPage: 200 });
  for (const u of us?.users ?? []) if (u.email?.includes("teste-s-")) await sr.auth.admin.deleteUser(u.id);
};
await limpar();
try {
  const mk = async (e) => (await sr.auth.admin.createUser({ email: e, password: "TesteE2E#2026!x", email_confirm: true })).data.user.id;
  const admId = await mk("teste-s-admin@arche-e2e.local");
  await sr.from("admin_profiles").insert({ user_id: admId, nome: "[TESTE-S] Admin", role: "admin" });
  const cliId = await mk("teste-s-cli@arche-e2e.local");
  await sr.from("client_profiles").insert({ user_id: cliId, nome: "[TESTE-S] Cli", empresa: "[TESTE-S] Emp", status: "ativo" });
  const anon = createClient(URL_SB, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { data: s } = await anon.auth.signInWithPassword({ email: "teste-s-admin@arche-e2e.local", password: "TesteE2E#2026!x" });
  const CK = `sb-${REF}-auth-token=${encodeURIComponent(JSON.stringify(s.session))}`;
  const patch = async (status, cookie = CK) => {
    const r = await fetch(BASE + "/api/admin/clientes", { method: "PATCH", headers: { cookie, "Content-Type": "application/json" }, body: JSON.stringify({ user_id: cliId, status }) });
    return { status: r.status, data: await r.json().catch(() => ({})) };
  };
  const p1 = await patch("pausado");
  ok("muda p/ status já aceito (pausado)", p1.status === 200);
  const { data: db1 } = await sr.from("client_profiles").select("status").eq("user_id", cliId).single();
  ok("banco reflete", db1?.status === "pausado");
  const p2 = await patch("em_analise");
  if (p2.status === 200) {
    const { data: db2 } = await sr.from("client_profiles").select("status").eq("user_id", cliId).single();
    ok("em_analise aceito (v28 já aplicado)", db2?.status === "em_analise");
  } else {
    ok("em_analise barrado COM AVISO claro (v28 pendente)", p2.status === 409 && /v28/.test(p2.data?.error || ""), JSON.stringify(p2.data));
  }
  const p3 = await patch("suspenso");
  ok("suspenso: mesmo comportamento coerente", p3.status === 200 || p3.status === 409);
  const p4 = await fetch(BASE + "/api/admin/clientes", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ user_id: cliId, status: "ativo" }) });
  ok("sem sessão → 401", p4.status === 401, "status=" + p4.status);
  const p5 = await patch("hackeado");
  ok("status inválido → 422", p5.status === 422, "status=" + p5.status);
} finally {
  await limpar();
  const { data: resto } = await sr.from("client_profiles").select("user_id").like("nome", "[TESTE-S]%");
  ok("limpeza total — zero resíduo", (resto ?? []).length === 0);
}
console.log(`\n=== STATUS: ${R.filter(Boolean).length} PASS · ${R.filter((x) => !x).length} FAIL de ${R.length} ===`);
process.exit(R.every(Boolean) ? 0 : 1);
