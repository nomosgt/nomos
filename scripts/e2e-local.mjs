/**
 * BATERIA E2E LOCAL — 3 personas fictícias ([TESTE]) exercitando os fluxos
 * reais por HTTP contra http://localhost:3000 (produção intocada no ar).
 * Criação autorizada pelo operador; limpeza via e2e-cleanup.mjs ao final.
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync, writeFileSync } from "fs";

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
const ok = (area, nome, cond, detalhe = "") => {
  R.push({ area, nome, pass: !!cond, detalhe });
  console.log((cond ? "PASS" : "FAIL") + ` [${area}] ${nome}` + (detalhe ? ` — ${detalhe}` : ""));
};

function cookieSb(session) {
  return `sb-${REF}-auth-token=${encodeURIComponent(JSON.stringify(session))}`;
}
async function http(method, path, { cookie, json, form } = {}) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  let body;
  if (json) { headers["Content-Type"] = "application/json"; body = JSON.stringify(json); }
  if (form) body = form;
  const r = await fetch(BASE + path, { method, headers, body, redirect: "manual" });
  let data = null;
  const ct = r.headers.get("content-type") || "";
  if (ct.includes("json")) data = await r.json().catch(() => null);
  else data = await r.text().catch(() => "");
  return { status: r.status, data, setCookie: r.headers.get("set-cookie") };
}

const F = { emails: { admin: "teste-admin@arche-e2e.local", cliente: "teste-cliente@arche-e2e.local" }, senha: "TesteE2E#2026!x" };
const ids = {};

try {
  /* ============ FIXTURES ============ */
  console.log("== FIXTURES ==");
  for (const [papel, email] of Object.entries(F.emails)) {
    const { data, error } = await sr.auth.admin.createUser({ email, password: F.senha, email_confirm: true });
    if (error) throw new Error("createUser " + papel + ": " + error.message);
    ids[papel] = data.user.id;
  }
  await sr.from("admin_profiles").insert({ user_id: ids.admin, nome: "[TESTE] Admin", role: "admin" });
  await sr.from("client_profiles").insert({ user_id: ids.cliente, nome: "[TESTE] Cliente", empresa: "[TESTE] Empresa Fictícia Ltda" });
  const { data: caso } = await sr.from("client_cases").insert({ client_id: ids.cliente, titulo: "[TESTE] Caso Fictício", tese: "[TESTE] Tese", etapa: 2, status: "em_andamento", potencial_estimado: 100000 }).select("id").single();
  ids.caso = caso.id;
  console.log("fixtures ok:", JSON.stringify(ids));

  /* sessões */
  const anon = () => createClient(URL_SB, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const sAdm = (await anon().auth.signInWithPassword({ email: F.emails.admin, password: F.senha })).data.session;
  const sCli = (await anon().auth.signInWithPassword({ email: F.emails.cliente, password: F.senha })).data.session;
  let CK_ADM = cookieSb(sAdm), CK_CLI = cookieSb(sCli);

  // valida formato do cookie ssr; fallback base64-
  let probe = await http("GET", "/api/admin/reunioes", { cookie: CK_ADM });
  if (probe.status === 403 || probe.status === 401) {
    const b64 = (s) => "base64-" + Buffer.from(JSON.stringify(s)).toString("base64url");
    CK_ADM = `sb-${REF}-auth-token=${b64(sAdm)}`; CK_CLI = `sb-${REF}-auth-token=${b64(sCli)}`;
    probe = await http("GET", "/api/admin/reunioes", { cookie: CK_ADM });
  }
  ok("infra", "sessão admin via cookie reconhecida", probe.status === 200, "GET /api/admin/reunioes=" + probe.status);

  /* ============ ADMIN ============ */
  console.log("== ADMIN ==");
  // cadastro de colaborador PELO FLUXO REAL
  const col = await http("POST", "/api/admin/colaboradores", { cookie: CK_ADM, json: { nome: "[TESTE] Colaborador", percentual: 10 } });
  ok("admin", "cadastrar colaborador (API real)", col.status === 200 && col.data?.codigo?.startsWith("ARC-"), JSON.stringify(col.data).slice(0, 80));
  ids.colabId = col.data?.id; ids.codigo = col.data?.codigo;

  // vínculo colaborador↔cliente (atribuição)
  // PATCH é o método real da UI p/ atribuição (PUT ali é deadlines do parceiro)
  const vin = await http("PATCH", "/api/admin/parceiros/tarefas", { cookie: CK_ADM, json: { parceiro_id: ids.colabId, client_ids: [ids.cliente] } });
  ok("admin", "atribuir cliente ao colaborador", vin.status === 200, "status=" + vin.status + " " + JSON.stringify(vin.data).slice(0, 60));

  // demanda com prazo p/ o colaborador, visível ao cliente
  const atv = await http("POST", "/api/admin/atividades", { cookie: CK_ADM, json: { titulo: "[TESTE] Demanda E2E", descricao: "fluxo", parceiro_id: ids.colabId, client_id: ids.cliente, case_id: ids.caso, prioridade: "alta", prazo: new Date(Date.now() + 86400000).toISOString(), visivel_cliente: true } });
  ok("admin", "criar demanda c/ prazo (deadline)", atv.status === 200, JSON.stringify(atv.data).slice(0, 80));
  ids.atividade = atv.data?.id || atv.data?.atividade?.id;

  // deadline v27: data de etapa + pendência + visibilidade
  const e1 = await http("PUT", "/api/admin/deadline", { cookie: CK_ADM, json: { case_id: ids.caso, etapa: 3, data: "2026-12-20" } });
  ok("admin", "deadline: definir data de etapa", e1.status === 200);
  const e2 = await http("POST", "/api/admin/deadline", { cookie: CK_ADM, json: { case_id: ids.caso, titulo: "[TESTE] Balancete" } });
  ok("admin", "deadline: criar pendência documental", e2.status === 200);
  const e3 = await http("GET", "/api/admin/deadline", { cookie: CK_ADM });
  const casoDl = (e3.data?.casos || []).find((c) => c.id === ids.caso);
  ok("admin", "deadline: GET reflete etapa+pendência", !!casoDl && casoDl.checklist.length === 1 && casoDl.datas.length === 1, JSON.stringify({ chk: casoDl?.checklist?.length, dt: casoDl?.datas?.length }));
  const e4 = await http("PATCH", "/api/admin/deadline", { cookie: CK_ADM, json: { case_id: ids.caso, visivel_cliente: false } });
  const e5 = await http("PATCH", "/api/admin/deadline", { cookie: CK_ADM, json: { case_id: ids.caso, visivel_cliente: true } });
  ok("admin", "deadline: alternar visível ao cliente", e4.status === 200 && e5.status === 200);

  // atualização na Sala (trabalho visível ao cliente)
  const pub = await http("POST", "/api/admin/parceiros", { cookie: CK_ADM, json: { case_id: ids.caso, titulo: "[TESTE] Atualização", corpo: "Trabalho publicado para o cliente ver." } });
  ok("admin", "publicar atualização na Sala", pub.status === 200);

  // aprovação enriquecida
  const apr = await http("POST", "/api/admin/aprovacoes", { cookie: CK_ADM, json: { client_id: ids.cliente, case_id: ids.caso, titulo: "[TESTE] Aprovação", corpo: "Autoriza a medida X?" } });
  ok("admin", "criar aprovação p/ cliente", apr.status === 200, JSON.stringify(apr.data).slice(0, 60));

  // financeiro atômico
  const fin = await http("POST", "/api/admin/clientes/financeiro", { cookie: CK_ADM, json: { case_id: ids.caso, tipo: "recuperado", valor: 5000, descricao: "[TESTE] lançamento" } });
  ok("admin", "lançamento financeiro (RPC)", fin.status === 200 && (fin.data?.atomico === true || fin.data?.ok), JSON.stringify(fin.data).slice(0, 60));

  // horas técnicas
  const hr = await http("POST", "/api/admin/horas", { cookie: CK_ADM, json: { client_id: ids.cliente, titulo: "[TESTE] Estimativa", horas: 8, valor: 2400 } });
  ok("admin", "criar estimativa de horas", hr.status === 200);

  // token antifraude
  const tk = await http("POST", "/api/admin/seguranca", { cookie: CK_ADM, json: { client_id: ids.cliente } });
  ok("admin", "gerar token antifraude", tk.status === 200 && /^\d{6}$/.test(tk.data?.token || ""), "token=" + (tk.data?.token || "-"));
  ids.token = tk.data?.token;

  // mensagem admin → cliente (FormData)
  const fd = new FormData();
  fd.set("client_id", ids.cliente); fd.set("conteudo", "[TESTE] Olá, aqui é a Arché.");
  const mg = await http("POST", "/api/admin/mensagens", { cookie: CK_ADM, form: fd });
  ok("admin", "enviar mensagem ao cliente", mg.status === 200, JSON.stringify(mg.data).slice(0, 60));

  // páginas SSR do admin carregam
  for (const p of ["/admin", "/admin/deadline", "/admin/mensagens", "/admin/clientes", "/admin/colaboradores", "/admin/atividades", "/admin/arquivos"]) {
    const pg = await http("GET", p, { cookie: CK_ADM });
    ok("admin", "página " + p, pg.status === 200, "status=" + pg.status);
  }

  /* ============ COLABORADOR ============ */
  console.log("== COLABORADOR ==");
  const lg = await http("POST", "/api/parceiros/auth", { json: { codigo: ids.codigo } });
  const CK_COL = (lg.setCookie || "").split(";")[0];
  ok("colab", "login por código", lg.status === 200 && CK_COL.includes("ngt_parceiros"));

  const minhas = await http("GET", "/api/parceiros/atividades", { cookie: CK_COL });
  const minha = (minhas.data?.atividades || []).find((a) => a.titulo === "[TESTE] Demanda E2E");
  ok("colab", "recebe a demanda do admin", !!minha, "qtde=" + (minhas.data?.atividades || []).length);

  const st1 = await http("PATCH", "/api/parceiros/atividades", { cookie: CK_COL, json: { id: minha?.id, status: "em_andamento" } });
  const st2 = await http("PATCH", "/api/parceiros/atividades", { cookie: CK_COL, json: { id: minha?.id, status: "aguardando_revisao" } });
  ok("colab", "inicia e envia p/ revisão", st1.status === 200 && st2.status === 200);

  const an = await http("POST", "/api/parceiros/analises", { cookie: CK_COL, json: { titulo: "[TESTE] Análise", client_id: ids.cliente, conteudo: { resumo: "teste" } } });
  ok("colab", "cria análise (rascunho)", an.status === 200, JSON.stringify(an.data).slice(0, 80));
  ids.analise = an.data?.id || an.data?.analise?.id;
  if (ids.analise) {
    const env1 = await http("PATCH", "/api/parceiros/analises", { cookie: CK_COL, json: { id: ids.analise, acao: "enviar" } });
    ok("colab", "envia análise p/ revisão", env1.status === 200, JSON.stringify(env1.data).slice(0, 60));
  }

  const ind = await http("POST", "/api/parceiros/indicacoes", { cookie: CK_COL, json: { empresa: "[TESTE] Indicada Ltda", contato_nome: "Fulano" } });
  ok("colab", "registra indicação", ind.status === 200);
  const reu = await http("POST", "/api/parceiros/reunioes", { cookie: CK_COL, json: { titulo: "[TESTE] Reunião colab" } });
  ok("colab", "solicita reunião", reu.status === 200);

  /* ============ CLIENTE ============ */
  console.log("== CLIENTE ==");
  for (const p of ["/sala", "/sala/projetos", "/sala/deadline", "/sala/financeiro", "/sala/seguranca", "/sala/horas"]) {
    const pg = await http("GET", p, { cookie: CK_CLI });
    ok("cliente", "página " + p, pg.status === 200, "status=" + pg.status);
  }
  const pgProj = await http("GET", "/sala/projetos", { cookie: CK_CLI });
  ok("cliente", "vê o caso fictício na Sala", String(pgProj.data).includes("[TESTE] Caso Fictício"));

  const segC = await http("GET", "/api/sala/seguranca", { cookie: CK_CLI });
  ok("cliente", "vê token antifraude", segC.data?.token === ids.token);
  const ver = await http("POST", "/api/sala/seguranca", { cookie: CK_CLI, json: { codigo: ids.token } });
  const ver2 = await http("POST", "/api/sala/seguranca", { cookie: CK_CLI, json: { codigo: "000000" } });
  ok("cliente", "verificador: válido/ inválido", ver.data?.valido === true && ver2.data?.valido === false);

  const hrs = await http("GET", "/api/sala/horas", { cookie: CK_CLI });
  const est = (hrs.data?.estimativas || []).find((e) => e.titulo === "[TESTE] Estimativa");
  const dec = await http("PATCH", "/api/sala/horas", { cookie: CK_CLI, json: { id: est?.id, decisao: "aprovada" } });
  const dec2 = await http("PATCH", "/api/sala/horas", { cookie: CK_CLI, json: { id: est?.id, decisao: "recusada" } });
  ok("cliente", "aprova horas (anti-race: 2ª decisão 409)", dec.status === 200 && dec2.status === 409, `${dec.status}/${dec2.status}`);

  // responde mensagem (FormData)
  const fd2 = new FormData(); fd2.set("conteudo", "[TESTE] Recebido, obrigado!");
  const resp = await http("POST", "/api/sala/mensagens", { cookie: CK_CLI, form: fd2 });
  ok("cliente", "responde mensagem", resp.status === 200, JSON.stringify(resp.data).slice(0, 60));

  const reuC = await http("POST", "/api/sala/reunioes", { cookie: CK_CLI, json: { titulo: "[TESTE] Reunião cliente" } });
  ok("cliente", "solicita reunião", reuC.status === 200);

  /* ============ ADMIN FECHA OS CICLOS ============ */
  console.log("== CICLOS ==");
  if (ids.analise) {
    const aprA = await http("PATCH", "/api/admin/analises", { cookie: CK_ADM, json: { id: ids.analise, acao: "aprovar" } });
    ok("ciclo", "admin aprova análise do colaborador", aprA.status === 200, JSON.stringify(aprA.data).slice(0, 60));
  }
  const reuL = await http("GET", "/api/admin/reunioes", { cookie: CK_ADM });
  const minhaReu = (reuL.data?.reunioes || []).find((r) => r.titulo === "[TESTE] Reunião cliente");
  const conf = await http("PATCH", "/api/admin/reunioes", { cookie: CK_ADM, json: { id: minhaReu?.id, status: "confirmada" } });
  ok("ciclo", "admin confirma reunião do cliente", conf.status === 200);
  const indL = await http("GET", "/api/admin/indicacoes", { cookie: CK_ADM });
  const minhaInd = (indL.data?.indicacoes || []).find((i) => i.empresa === "[TESTE] Indicada Ltda");
  const mov = await http("PATCH", "/api/admin/indicacoes", { cookie: CK_ADM, json: { id: minhaInd?.id, status: "em_contato" } });
  ok("ciclo", "admin move indicação no funil", mov.status === 200);

  /* ============ ISOLAMENTO / NEGATIVOS ============ */
  console.log("== ISOLAMENTO ==");
  const x1 = await http("GET", "/api/admin/reunioes", { cookie: CK_CLI });
  ok("isolamento", "cliente barrado em rota admin", x1.status === 403, "status=" + x1.status);
  const x2 = await http("GET", "/api/admin/deadline", { cookie: CK_COL });
  ok("isolamento", "colaborador barrado em rota admin", x2.status === 403 || x2.status === 401, "status=" + x2.status);
  const x3 = await http("PATCH", "/api/parceiros/atividades", { cookie: CK_COL, json: { id: ids.atividade, status: "cancelada" } });
  ok("isolamento", "colaborador não cancela demanda (422)", x3.status === 422, "status=" + x3.status);
} catch (e) {
  console.log("ERRO FATAL:", e.message);
} finally {
  writeFileSync(new URL("./e2e-ids.json", import.meta.url), JSON.stringify(ids, null, 1));
  const pass = R.filter((r) => r.pass).length;
  console.log(`\n=== RESULTADO: ${pass} PASS · ${R.length - pass} FAIL de ${R.length} ===`);
  for (const r of R.filter((r) => !r.pass)) console.log("FALHOU:", r.area, "·", r.nome, "·", r.detalhe);
}
