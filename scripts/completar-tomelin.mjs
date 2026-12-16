/**
 * TOMELIN já existe (cbc4d7fd…) — diagnostica e COMPLETA o cadastro:
 * casos, checklist, vínculo/demanda Gabriela, update da Sala, senha nova.
 * Não duplica nada: só cria o que não existir.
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

const UID = "cbc4d7fd-7532-4fe8-85f8-0cad54b1b02f";

// ---- diagnóstico
const { data: perfil } = await sr.from("client_profiles").select("*").eq("user_id", UID).single();
const { data: au } = await sr.auth.admin.getUserById(UID);
const { data: casosEx } = await sr.from("client_cases").select("id, titulo, etapa, status, potencial_estimado").eq("client_id", UID);
console.log("perfil:", JSON.stringify({ nome: perfil?.nome, empresa: perfil?.empresa, cnpj: perfil?.cnpj, telefone: perfil?.telefone, status: perfil?.status }));
console.log("login:", au?.user?.email ?? "SEM AUTH USER");
console.log("casos existentes:", (casosEx ?? []).length, JSON.stringify((casosEx ?? []).map((c) => c.titulo)));

// ---- saneia o perfil (trim, empresa)
await sr.from("client_profiles").update({
  nome: (perfil?.nome || "Frigorífico Tomelin").trim(),
  empresa: (perfil?.empresa || "Frigorífico Tomelin").trim() || "Frigorífico Tomelin",
}).eq("user_id", UID);

// ---- casos do cronograma (cria só os que não existem por prefixo do tributo)
const CASOS = [
  { titulo: "PIS/COFINS — Crédito presumido agroindústria (reversão integral do estorno)", tese: "Tese contenciosa — Confiança C", pot: 4963710 },
  { titulo: "PIS/COFINS — Créditos ordinários da não cumulatividade (ECD/balancete)", tese: "Créditos não apropriados sobre custos e despesas", pot: 691697 },
  { titulo: "ICMS/SC — Recomposição do crédito presumido de saída à faixa de 4%", tese: "Hipótese sujeita ao DCIP/Regime Especial", pot: 254780 },
  { titulo: "IRPJ — Saldo negativo não compensado (2022–2023)", tese: "Valor real contabilizado", pot: 161359 },
];
const temParecido = (t) => (casosEx ?? []).some((c) => (c.titulo || "").toLowerCase().slice(0, 25) === t.toLowerCase().slice(0, 25));
let principal = (casosEx ?? []).find((c) => /agroind/i.test(c.titulo || ""))?.id ?? null;
let criados = 0;
for (const c of CASOS) {
  if (temParecido(c.titulo)) { console.log("caso já existe (pulado):", c.titulo.slice(0, 40)); continue; }
  const { data, error } = await sr.from("client_cases").insert({
    client_id: UID, titulo: c.titulo, tese: c.tese, etapa: 4, status: "em_andamento", potencial_estimado: c.pot,
  }).select("id").single();
  if (error) { console.log("ERRO caso:", error.message); continue; }
  criados++;
  if (/agroind/i.test(c.titulo)) principal = data.id;
  await sr.from("case_audit").insert({ case_id: data.id, client_id: UID, evento: "Caso criado a partir do cronograma de 16/12/2026", autor: "Automação (operador)" }).then(() => {}, () => {});
}
if (!principal) principal = (await sr.from("client_cases").select("id").eq("client_id", UID).order("potencial_estimado", { ascending: false }).limit(1).single()).data?.id;
console.log("casos criados agora:", criados, "| caso principal:", principal);

// ---- checklist (só se o caso principal ainda não tiver)
const { data: chkEx } = await sr.from("case_checklist").select("id").eq("case_id", principal).limit(1);
if ((chkEx ?? []).length === 0) {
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
  let n = 0;
  for (const t of DOCS) {
    const { error } = await sr.from("case_checklist").insert({ case_id: principal, titulo: t });
    if (!error) n++; else { console.log("ERRO checklist:", error.message); break; }
  }
  console.log("checklist criado:", n, "itens");
} else console.log("checklist já existia — intocado");

// ---- Gabriela: vínculo + demanda (se não houver)
const { data: gab } = await sr.from("parceiros_codigos").select("id, nome").ilike("nome", "%gabriela%").eq("ativo", true).limit(1).maybeSingle();
if (gab) {
  await sr.from("parceiro_clientes").insert({ parceiro_id: gab.id, client_id: UID }).then(
    () => console.log("vínculo Gabriela↔Tomelin criado"),
    (e) => console.log("vínculo: " + (e?.message?.includes("duplicate") ? "já existia" : e?.message)));
  const { data: atvEx } = await sr.from("atividades").select("id").eq("client_id", UID).ilike("titulo", "%cronograma%").limit(1);
  if ((atvEx ?? []).length === 0) {
    const { error } = await sr.from("atividades").insert({
      titulo: "[Tomelin] Cronograma dos projetos da análise (memórias de cálculo e execução)",
      descricao: "Item 2.3 do cronograma de 16/12/2026. Prioritários: procuração e-CAC, notas de aquisição de suínos, contratos de integração.",
      parceiro_id: gab.id, client_id: UID, case_id: principal,
      prioridade: "alta", status: "pendente", visivel_cliente: false,
    });
    console.log("demanda Gabriela:", error ? "ERRO " + error.message : "criada");
  } else console.log("demanda já existia");
} else console.log("AVISO: Gabriela não encontrada");

// ---- update na Sala (se não houver)
const { data: updEx } = await sr.from("case_updates").select("id").eq("case_id", principal).ilike("titulo", "%Análise inicial%").limit(1);
if ((updEx ?? []).length === 0) {
  const { error } = await sr.from("case_updates").insert({
    case_id: principal, tipo: "marco",
    titulo: "Análise inicial concluída — R$ 6,20 mi em oportunidades identificadas",
    corpo: "A análise inicial (todos os tributos) identificou R$ 6.199.685 em oportunidades, atualizadas pela SELIC: PIS/COFINS crédito presumido agroindústria (R$ 4,96 mi), créditos ordinários da não cumulatividade (R$ 691,7 mil), ICMS/SC crédito presumido 4% (R$ 254,8 mil) e saldo negativo de IRPJ 2022–2023 (R$ 161,4 mil). Próximo passo: envio da documentação solicitada para refinar os valores — prioridade para a procuração e-CAC, as notas de aquisição de suínos e os contratos de integração.",
  });
  console.log("update Sala:", error ? "ERRO " + error.message : "publicado");
} else console.log("update já existia");

// ---- senha nova (operador pediu login e senha)
const chars = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
const b = randomBytes(14); let senha = "";
for (let i = 0; i < 12; i++) senha += chars[b[i] % chars.length];
senha += "#" + (10 + (b[13] % 90));
const { error: sErr } = await sr.auth.admin.updateUserById(UID, { password: senha });
console.log("\n=== ACESSO TOMELIN ===");
console.log("login:", au?.user?.email);
console.log("senha temporária:", sErr ? "ERRO " + sErr.message : senha);
