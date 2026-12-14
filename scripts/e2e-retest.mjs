/** Reteste pontual: atribuição cliente↔colaborador (método correto: PATCH). */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter((l) => l.includes("=") && !l.trim().startsWith("#")).map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]));
const ids = JSON.parse(readFileSync(new URL("./e2e-ids.json", import.meta.url), "utf8"));
const REF = env.NEXT_PUBLIC_SUPABASE_URL.replace("https://", "").split(".")[0];
const anon = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const sr = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const s = (await anon.auth.signInWithPassword({ email: "teste-admin@arche-e2e.local", password: "TesteE2E#2026!x" })).data.session;
const CK = `sb-${REF}-auth-token=${encodeURIComponent(JSON.stringify(s))}`;
const r = await fetch("http://localhost:3000/api/admin/parceiros/tarefas", { method: "PATCH", headers: { "Content-Type": "application/json", cookie: CK }, body: JSON.stringify({ parceiro_id: ids.colabId, client_ids: [ids.cliente] }) });
console.log("PATCH atribuição →", r.status, JSON.stringify(await r.json().catch(() => null)).slice(0, 80));
const { data } = await sr.from("parceiro_clientes").select("client_id").eq("parceiro_id", ids.colabId);
console.log("vínculo gravado no banco:", JSON.stringify(data));
console.log(r.status === 200 && data?.length === 1 && data[0].client_id === ids.cliente ? "PASS — atribuição funcionando (era PATCH)" : "FAIL");
