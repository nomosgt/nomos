/**
 * TESTE — documento destinado a colaborador específico (isolamento por pasta).
 * Fixtures [TESTE-D], limpeza no fim.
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
const sr = createClient(URL_SB, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const BASE = "http://localhost:3000";
const R = [];
const ok = (n, c, d = "") => { R.push(!!c); console.log((c ? "PASS" : "FAIL") + " " + n + (d ? " — " + d : "")); };

const limpar = async () => {
  const { data: cs } = await sr.from("parceiros_codigos").select("id").like("nome", "[TESTE-D]%");
  for (const c of cs ?? []) {
    const { data: fs } = await sr.storage.from("parceiros").list(c.id, { limit: 100 });
    if (fs?.length) await sr.storage.from("parceiros").remove(fs.map((f) => `${c.id}/${f.name}`));
  }
  await sr.from("parceiros_codigos").delete().like("nome", "[TESTE-D]%");
  const { data: us } = await sr.auth.admin.listUsers({ perPage: 200 });
  for (const u of us?.users ?? []) if (u.email?.includes("teste-d-")) await sr.auth.admin.deleteUser(u.id);
};
await limpar();

try {
  const { data: admU } = await sr.auth.admin.createUser({ email: "teste-d-admin@arche-e2e.local", password: "TesteE2E#2026!x", email_confirm: true });
  await sr.from("admin_profiles").insert({ user_id: admU.user.id, nome: "[TESTE-D] Admin", role: "admin" });
  const anon = createClient(URL_SB, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { data: s } = await anon.auth.signInWithPassword({ email: "teste-d-admin@arche-e2e.local", password: "TesteE2E#2026!x" });
  const CK = `sb-${REF}-auth-token=${encodeURIComponent(JSON.stringify(s.session))}`;

  // dois colaboradores — pra provar o isolamento entre pastas
  const mk = async (nome, cod) => (await sr.from("parceiros_codigos").insert({ nome, codigo: cod, ativo: true }).select("id").single()).data.id;
  const colA = await mk("[TESTE-D] Ana", "ARC-TDA" + Math.floor(Math.random() * 999));
  const colB = await mk("[TESTE-D] Bia", "ARC-TDB" + Math.floor(Math.random() * 999));

  const PDF = Buffer.from("%PDF-1.4 teste-doc-colab %%EOF");
  const fd = new FormData();
  fd.set("file", new File([PDF], "[TESTE-D] instrucoes.pdf", { type: "application/pdf" }));
  fd.set("parceiro_id", colA);
  const r1 = await fetch(BASE + "/api/admin/arquivos-colaborador", { method: "POST", headers: { cookie: CK }, body: fd });
  const j1 = await r1.json();
  ok("admin envia documento ao colaborador A", r1.status === 200 && j1.path?.startsWith(colA + "/"), JSON.stringify(j1).slice(0, 80));

  const { data: naA } = await sr.storage.from("parceiros").list(colA, { limit: 10 });
  const { data: naB } = await sr.storage.from("parceiros").list(colB, { limit: 10 });
  ok("arquivo está na pasta de A", (naA ?? []).some((f) => f.name.includes("instrucoes")));
  ok("pasta de B continua vazia (nada se mistura)", (naB ?? []).length === 0);

  // sem sessão → bloqueado; colaborador inexistente → 404
  const fd2 = new FormData();
  fd2.set("file", new File([PDF], "x.pdf", { type: "application/pdf" })); fd2.set("parceiro_id", colA);
  const r2 = await fetch(BASE + "/api/admin/arquivos-colaborador", { method: "POST", body: fd2 });
  ok("sem sessão → 401", r2.status === 401, "status=" + r2.status);
  const fd3 = new FormData();
  fd3.set("file", new File([PDF], "x.pdf", { type: "application/pdf" })); fd3.set("parceiro_id", "00000000-0000-4000-8000-000000000000");
  const r3 = await fetch(BASE + "/api/admin/arquivos-colaborador", { method: "POST", headers: { cookie: CK }, body: fd3 });
  ok("colaborador inexistente → 404", r3.status === 404, "status=" + r3.status);
} finally {
  await limpar();
  const { data: resto } = await sr.from("parceiros_codigos").select("id").like("nome", "[TESTE-D]%");
  ok("limpeza total — zero resíduo", (resto ?? []).length === 0);
}
console.log(`\n=== DOC→COLAB: ${R.filter(Boolean).length} PASS · ${R.filter((x) => !x).length} FAIL de ${R.length} ===`);
process.exit(R.every(Boolean) ? 0 : 1);
