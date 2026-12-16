/**
 * SMOKE HANDOFF — módulo extra à bateria de 46: fluxos de ponta a ponta
 * com arquivos BINÁRIOS REAIS no storage e o checklist no modelo definitivo
 * (ADM controla; colaborador SÓ visualiza). Fixtures [TESTE-H], limpeza total.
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
const ok = (nome, cond, det = "") => { R.push(!!cond); console.log((cond ? "PASS" : "FAIL") + " " + nome + (det ? " — " + det : "")); };
const http = async (method, path, { cookie, json, form } = {}) => {
  const headers = {}; if (cookie) headers.cookie = cookie;
  let body; if (json) { headers["Content-Type"] = "application/json"; body = JSON.stringify(json); }
  if (form) body = form;
  const r = await fetch(BASE + path, { method, headers, body, redirect: "manual" });
  let data = null; const ct = r.headers.get("content-type") || "";
  if (ct.includes("json")) data = await r.json().catch(() => null); else data = await r.text().catch(() => "");
  return { status: r.status, data, setCookie: r.headers.get("set-cookie"), ct };
};

const EMAIL_ADM = "teste-h-admin@arche-e2e.local";
const EMAIL_CLI = "teste-h-cliente@arche-e2e.local";
const SENHA = "TesteE2E#2026!x";
const limpar = async () => {
  // storage primeiro (prefixos de casos [TESTE-H])
  const { data: casosT } = await sr.from("client_cases").select("id").like("titulo", "[TESTE-H]%");
  for (const c of casosT ?? []) {
    const { data: fs } = await sr.storage.from("case-documents").list(c.id, { limit: 100 });
    if (fs?.length) await sr.storage.from("case-documents").remove(fs.map((f) => `${c.id}/${f.name}`));
  }
  const { data: us } = await sr.auth.admin.listUsers({ perPage: 200 });
  for (const u of us?.users ?? []) if (u.email?.includes("teste-h-")) await sr.auth.admin.deleteUser(u.id);
  await sr.from("parceiros_codigos").delete().like("nome", "[TESTE-H]%");
  // órfãos que sobrevivem ao cascade (FKs set null): varrer por prefixo
  for (const t of ["atividades", "analises", "reunioes", "horas_estimativas"]) {
    await sr.from(t).delete().like("titulo", "[TESTE-H]%").then(() => {}, () => {});
  }
  await sr.from("indicacoes").delete().like("empresa", "[TESTE-H]%").then(() => {}, () => {});
};
await limpar();

try {
  /* ===== fixtures mínimas: só o admin (o resto nasce PELAS APIS REAIS) ===== */
  const { data: admU } = await sr.auth.admin.createUser({ email: EMAIL_ADM, password: SENHA, email_confirm: true });
  await sr.from("admin_profiles").insert({ user_id: admU.user.id, nome: "[TESTE-H] Admin", role: "admin" });
  const anon = createClient(URL_SB, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { data: sA } = await anon.auth.signInWithPassword({ email: EMAIL_ADM, password: SENHA });
  const CK_ADM = `sb-${REF}-auth-token=${encodeURIComponent(JSON.stringify(sA.session))}`;

  console.log("== HANDOFF: NASCIMENTO PELOS FLUXOS REAIS ==");
  // 1. admin cria COLABORADOR pela API real
  const col = await http("POST", "/api/admin/colaboradores", { cookie: CK_ADM, json: { nome: "[TESTE-H] Colab", percentual: 10 } });
  ok("admin cria colaborador", col.status === 200 && col.data?.codigo?.startsWith("ARC-"), col.data?.codigo);
  // 2. admin cria CLIENTE pela API real (gera senha temporária)
  const cli = await http("POST", "/api/admin/clientes", { cookie: CK_ADM, json: { nome: "[TESTE-H] Resp", email: EMAIL_CLI, empresa: "[TESTE-H] Empresa", telefone: "(11) 91234-5678" } });
  ok("admin cria cliente (senha temporária gerada)", cli.status === 200 && !!cli.data?.temp_password);
  const cliId = cli.data?.user_id;
  // 3. CLIENTE LOGA com a senha temporária — prova o handoff do acesso
  const { data: sC, error: eC } = await anon.auth.signInWithPassword({ email: EMAIL_CLI, password: cli.data?.temp_password || "x" });
  ok("cliente loga com a senha temporária", !eC && !!sC?.session);
  const CK_CLI = `sb-${REF}-auth-token=${encodeURIComponent(JSON.stringify(sC.session))}`;
  // 4. COLABORADOR LOGA pelo código
  const lg = await http("POST", "/api/parceiros/auth", { json: { codigo: col.data?.codigo } });
  const CK_COL = (lg.setCookie || "").split(";")[0];
  ok("colaborador loga pelo código", lg.status === 200 && CK_COL.includes("ngt_parceiros"));
  // 5. atribuição colaborador↔cliente (método real)
  const vin = await http("PATCH", "/api/admin/parceiros/tarefas", { cookie: CK_ADM, json: { parceiro_id: col.data?.id, client_ids: [cliId] } });
  ok("admin atribui cliente ao colaborador", vin.status === 200);
  // caso (trabalho) do cliente
  const { data: caso } = await sr.from("client_cases").insert({ client_id: cliId, titulo: "[TESTE-H] Caso Handoff", etapa: 3, status: "em_andamento", potencial_estimado: 50000 }).select("id").single();

  console.log("== CHECKLIST: ADM CONTROLA · COLABORADOR SÓ VÊ ==");
  const k1 = await http("POST", "/api/admin/deadline", { cookie: CK_ADM, json: { case_id: caso.id, titulo: "[TESTE-H] Procuração e-CAC" } });
  ok("adm cria item do checklist", k1.status === 200);
  const kg = await http("GET", "/api/admin/deadline", { cookie: CK_ADM });
  const itemId = (kg.data?.projetos ?? kg.data?.casos ?? []).flatMap((p) => p.checklist || []).find((i) => i.titulo?.startsWith("[TESTE-H]"))?.id
    || (await sr.from("case_checklist").select("id").eq("case_id", caso.id).single()).data?.id;
  const cv0 = await http("GET", "/api/parceiros/checklist", { cookie: CK_COL });
  ok("colaborador VÊ o item (pendente)", cv0.status === 200 && (cv0.data?.itens || []).some((i) => i.id === itemId && !i.concluido));
  const kt = await http("PATCH", "/api/admin/deadline", { cookie: CK_ADM, json: { checklist_id: itemId, concluido: true } });
  ok("adm marca documento em mãos", kt.status === 200);
  const cv1 = await http("GET", "/api/parceiros/checklist", { cookie: CK_COL });
  ok("colaborador VÊ a atualização do adm", (cv1.data?.itens || []).some((i) => i.id === itemId && i.concluido));
  const kp = await http("PATCH", "/api/parceiros/checklist", { cookie: CK_COL, json: { id: itemId, concluido: false } });
  ok("colaborador NÃO consegue alterar (405)", kp.status === 405, "status=" + kp.status);
  const { data: aindaOk } = await sr.from("case_checklist").select("concluido").eq("id", itemId).single();
  ok("banco intacto após tentativa do colaborador", aindaOk?.concluido === true);

  console.log("== UPLOADS BINÁRIOS REAIS ==");
  const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\nxref\n0 4\ntrailer<</Size 4/Root 1 0 R>>\n%%EOF");
  // 6. admin sobe documento VISÍVEL AO CLIENTE (Ações Rápidas / ficha)
  const fd1 = new FormData();
  fd1.set("file", new File([PDF], "[TESTE-H] contrato.pdf", { type: "application/pdf" }));
  fd1.set("case_id", caso.id); fd1.set("visibilidade", "cliente"); fd1.set("categoria", "contrato");
  const up1 = await http("POST", "/api/admin/clientes/documentos", { cookie: CK_ADM, form: fd1 });
  ok("admin faz upload real (PDF → storage)", up1.status === 200, JSON.stringify(up1.data).slice(0, 70));
  const { data: docRow } = await sr.from("case_documents").select("id, storage_path, visibilidade").eq("case_id", caso.id).like("nome", "[TESTE-H]%").single();
  const dl = docRow ? await sr.storage.from("case-documents").download(docRow.storage_path) : { error: { message: "sem registro" } };
  ok("arquivo EXISTE no bucket (download via storage)", !dl.error && (await dl.data?.arrayBuffer())?.byteLength === PDF.byteLength);
  // 7. cliente ABRE o documento (rota assinada da Sala) — segue o redirect e baixa de verdade
  const ver = await fetch(BASE + `/api/sala/documentos/baixar?path=${encodeURIComponent(docRow?.storage_path || "")}&modo=ver`, { headers: { cookie: CK_CLI }, redirect: "manual" });
  const loc = ver.headers.get("location");
  let baixou = false;
  if ([302, 303, 307].includes(ver.status) && loc) {
    const bin = await fetch(loc);
    baixou = bin.ok && (await bin.arrayBuffer()).byteLength === PDF.byteLength;
  } else if (ver.status === 200) {
    baixou = (await ver.arrayBuffer()).byteLength === PDF.byteLength;
  }
  ok("cliente abre e BAIXA o documento na Sala (bytes conferidos)", baixou, "status=" + ver.status);
  // 8. colaborador sobe arquivo REAL no drive dele
  const fd2 = new FormData();
  fd2.set("file", new File([PDF], "[TESTE-H] minuta.pdf", { type: "application/pdf" }));
  const up2 = await http("POST", "/api/parceiros/upload", { cookie: CK_COL, form: fd2 });
  ok("colaborador faz upload real", up2.status === 200 && !!up2.data?.path, JSON.stringify(up2.data).slice(0, 70));
  ids_upload_colab = up2.data?.path;

  console.log("== DIA A DIA: DEMANDA → REVISÃO → MENSAGEM ==");
  const atv = await http("POST", "/api/admin/atividades", { cookie: CK_ADM, json: { titulo: "[TESTE-H] Demanda", parceiro_id: col.data?.id, client_id: cliId, case_id: caso.id, prioridade: "alta", prazo: new Date(Date.now() + 864e5).toISOString(), visivel_cliente: false } });
  ok("admin cria demanda c/ prazo", atv.status === 200);
  const mv = await http("PATCH", "/api/parceiros/atividades", { cookie: CK_COL, json: { id: atv.data?.id, status: "aguardando_revisao" } });
  ok("colaborador envia p/ revisão", mv.status === 200);
  const adiar = await http("PATCH", "/api/admin/atividades", { cookie: CK_ADM, json: { id: atv.data?.id, prazo: new Date(Date.now() + 3 * 864e5).toISOString() } });
  ok("admin adia prazo (deadline por colaborador)", adiar.status === 200);
  const fdm = new FormData(); fdm.set("client_id", cliId); fdm.set("conteudo", "[TESTE-H] Bem-vindo!");
  const msg = await http("POST", "/api/admin/mensagens", { cookie: CK_ADM, form: fdm });
  ok("admin manda mensagem ao cliente", msg.status === 200);
  const pub = await http("POST", "/api/admin/parceiros", { cookie: CK_ADM, json: { case_id: caso.id, titulo: "[TESTE-H] Marco", corpo: "Análise iniciada." } });
  ok("admin publica atualização na Sala", pub.status === 200);

  console.log("== PÁGINAS-CHAVE (render sem erro, sessões vivas) ==");
  for (const [p, ck] of [["/admin", CK_ADM], ["/admin/deadline", CK_ADM], ["/admin/clientes", CK_ADM], ["/parceiros", CK_COL], ["/sala", CK_CLI], ["/sala/documentos", CK_CLI], ["/sala/mensagens", CK_CLI]]) {
    const r = await http("GET", p, { cookie: ck });
    ok(`página ${p}`, r.status === 200, "status=" + r.status);
  }

  console.log("== EXCLUSÃO COMPLETA (com arquivo no storage) ==");
  const del = await http("DELETE", `/api/admin/clientes?user_id=${cliId}`, { cookie: CK_ADM });
  ok("admin exclui cliente — arquivo do bucket junto", del.status === 200 && del.data?.arquivos_removidos >= 1, JSON.stringify(del.data));
  const { data: sobras } = await sr.storage.from("case-documents").list(caso.id, { limit: 10 });
  ok("arquivo sumiu do bucket (list no prefixo = 0)", (sobras ?? []).length === 0);
  const salaPos = await http("GET", "/sala", { cookie: CK_CLI });
  ok("sessão do cliente excluído morre (/sala redireciona)", salaPos.status === 307 || salaPos.status === 303, "status=" + salaPos.status);
  const re = await http("POST", "/api/admin/clientes", { cookie: CK_ADM, json: { nome: "[TESTE-H] Recriado", email: EMAIL_CLI, empresa: "[TESTE-H] Empresa" } });
  ok("mesmo e-mail recriado na hora", re.status === 200 && !!re.data?.temp_password);
} finally {
  console.log("== LIMPEZA TOTAL ==");
  // drive do colaborador
  try {
    const { data: colabRow } = await sr.from("parceiros_codigos").select("id").like("nome", "[TESTE-H]%").maybeSingle();
    if (colabRow) {
      const { data: fs } = await sr.storage.from("case-documents").list(`parceiros/${colabRow.id}`, { limit: 100 }).catch(() => ({ data: null }));
      if (fs?.length) await sr.storage.from("case-documents").remove(fs.map((f) => `parceiros/${colabRow.id}/${f.name}`));
    }
  } catch { /* drive pode usar outro prefixo — varrido abaixo */ }
  if (typeof ids_upload_colab === "string" && ids_upload_colab) {
    for (const b of ["case-documents", "parceiros", "parceiros-drive"]) await sr.storage.from(b).remove([ids_upload_colab]).catch(() => {});
  }
  await limpar();
  const [{ data: rp }, { data: rc }, { data: rk }] = await Promise.all([
    sr.from("client_profiles").select("user_id").like("nome", "[TESTE-H]%"),
    sr.from("client_cases").select("id").like("titulo", "[TESTE-H]%"),
    sr.from("parceiros_codigos").select("id").like("nome", "[TESTE-H]%"),
  ]);
  const { data: us } = await sr.auth.admin.listUsers({ perPage: 200 });
  const authResto = (us?.users ?? []).filter((u) => u.email?.includes("teste-h-")).length;
  ok("zero resíduo (perfis, casos, colab, auth)", (rp ?? []).length + (rc ?? []).length + (rk ?? []).length + authResto === 0);
}
var ids_upload_colab;
console.log(`\n=== HANDOFF: ${R.filter(Boolean).length} PASS · ${R.filter((x) => !x).length} FAIL de ${R.length} ===`);
process.exit(R.every(Boolean) ? 0 : 1);
