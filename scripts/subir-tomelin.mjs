/**
 * FRIGORÍFICO TOMELIN — cadastro completo a partir do cronograma (16/12/2026).
 * Cria: login+senha, perfil, 4 casos (achados da análise), checklist de 10
 * documentos (1/9/10 prioritários), vínculo + demanda p/ Gabriela, atualização
 * na Sala. Autorizado pelo operador. Idempotente: aborta se CNPJ já existir.
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
import { randomBytes } from "crypto";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/).filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
);
const sr = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const CNPJ = "78663945000180";
const EMAIL = "tomelin@archebrasil.com.br"; // placeholder de login — trocar pelo e-mail real do responsável
function gerarSenha() {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  const b = randomBytes(14);
  let s = ""; for (let i = 0; i < 12; i++) s += chars[b[i] % chars.length];
  return s + "#" + (10 + (b[13] % 90));
}

const { data: ja } = await sr.from("client_profiles").select("user_id, nome").eq("cnpj", CNPJ).maybeSingle();
if (ja) { console.log("JÁ EXISTE perfil com esse CNPJ:", JSON.stringify(ja), "— nada criado."); process.exit(0); }

const senha = gerarSenha();
const { data: created, error: cErr } = await sr.auth.admin.createUser({
  email: EMAIL, password: senha, email_confirm: true,
  user_metadata: { nome: "Frigorífico Tomelin", empresa: "Frigorífico Tomelin" },
});
if (cErr) { console.log("ERRO createUser:", cErr.message); process.exit(1); }
const uid = created.user.id;

const { error: pErr } = await sr.from("client_profiles").insert({
  user_id: uid, nome: "Frigorífico Tomelin", empresa: "Frigorífico Tomelin",
  cnpj: CNPJ, status: "ativo",
});
if (pErr) { await sr.auth.admin.deleteUser(uid); console.log("ERRO perfil:", pErr.message); process.exit(1); }

// 4 achados da análise (Gabriela Piubeli) — valores Tot. SELIC do cronograma
const CASOS = [
  { titulo: "PIS/COFINS — Crédito presumido agroindústria (reversão integral do estorno)", tese: "Tese contenciosa — Confiança C", pot: 4963710 },
  { titulo: "PIS/COFINS — Créditos ordinários da não cumulatividade (ECD/balancete)", tese: "Créditos não apropriados sobre custos e despesas", pot: 691697 },
  { titulo: "ICMS/SC — Recomposição do crédito presumido de saída à faixa de 4%", tese: "Hipótese sujeita ao DCIP/Regime Especial", pot: 254780 },
  { titulo: "IRPJ — Saldo negativo não compensado (2022–2023)", tese: "Valor real contabilizado", pot: 161359 },
];
const caseIds = [];
for (const c of CASOS) {
  const { data, error } = await sr.from("client_cases").insert({
    client_id: uid, titulo: c.titulo, tese: c.tese,
    etapa: 4, status: "em_andamento", potencial_estimado: c.pot,
  }).select("id").single();
  if (error) { console.log("ERRO caso:", c.titulo, error.message); process.exit(1); }
  caseIds.push(data.id);
  await sr.from("case_audit").insert({ case_id: data.id, client_id: uid, evento: "Caso criado a partir do cronograma de 16/12/2026", autor: "Automação (operador)" }).then(() => {}, () => {});
}

// Checklist de documentação (item 2.1 do cronograma — prazo 15/12, Gabriela)
const DOCS = [
  "[PRIORITÁRIO] Procuração da Receita Federal (e-CAC) com amplos poderes",
  "Balancetes mensais, não acumulados e antes do encerramento, desde jan/2022",
  "DREs mensais desde jan/2022",
  "DIME desde jan/2022",
  "Memória de cálculo do IRPJ/CSLL desde jan/2022",
  "Memória de cálculo do PIS/COFINS desde jan/2022",
  "Laudo técnico de consumo de energia elétrica (os dois mais recentes)",
  "Laudos que a empresa julgar relevante compartilhar",
  "[PRIORITÁRIO] Amostragem de notas/recibos da aquisição de suínos para abate (um mês relevante)",
  "[PRIORITÁRIO] Contratos de integração ou parceria com os suinocultores, se houver",
];
for (const t of DOCS) {
  const { error } = await sr.from("case_checklist").insert({ case_id: caseIds[0], titulo: t });
  if (error) { console.log("ERRO checklist:", error.message); break; }
}

// Gabriela: vínculo ao cliente + demanda do item 2.3
const { data: gab } = await sr.from("parceiros_codigos").select("id, nome").ilike("nome", "%gabriela%").eq("ativo", true).limit(1).maybeSingle();
if (gab) {
  await sr.from("parceiro_clientes").insert({ parceiro_id: gab.id, client_id: uid }).then(() => {}, () => {});
  const { error: aErr } = await sr.from("atividades").insert({
    titulo: "[Tomelin] Cronograma dos projetos da análise (memórias de cálculo e execução)",
    descricao: "Item 2.3 do cronograma de 16/12/2026. Documentos prioritários solicitados: procuração e-CAC, notas de aquisição de suínos, contratos de integração.",
    parceiro_id: gab.id, client_id: uid, case_id: caseIds[0],
    prioridade: "alta", status: "pendente", visivel_cliente: false,
  });
  console.log("Gabriela:", gab.nome, aErr ? "ERRO atividade: " + aErr.message : "vínculo + demanda criados");
} else {
  console.log("AVISO: colaboradora Gabriela não encontrada — vínculo/demanda não criados.");
}

// Atualização visível na Sala do cliente
await sr.from("case_updates").insert({
  case_id: caseIds[0],
  tipo: "marco",
  titulo: "Análise inicial concluída — R$ 6,20 mi em oportunidades identificadas",
  corpo: "A análise inicial (todos os tributos) identificou R$ 6.199.685 em oportunidades, atualizadas pela SELIC: PIS/COFINS crédito presumido agroindústria (R$ 4,96 mi), créditos ordinários da não cumulatividade (R$ 691,7 mil), ICMS/SC crédito presumido 4% (R$ 254,8 mil) e saldo negativo de IRPJ 2022–2023 (R$ 161,4 mil). Próximo passo: envio da documentação solicitada para refinar os valores — prioridade para a procuração e-CAC, as notas de aquisição de suínos e os contratos de integração.",
}).then(({ error }) => console.log("update Sala:", error ? "ERRO " + error.message : "ok"));

console.log("\n=== TOMELIN CRIADO ===");
console.log("user_id:", uid);
console.log("login:", EMAIL);
console.log("senha temporária:", senha);
console.log("casos:", caseIds.length, "| checklist:", DOCS.length, "itens no caso 1 (PIS/COFINS agroindústria)");
