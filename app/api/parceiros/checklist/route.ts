import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { z } from "zod";

export const runtime = "nodejs";

/**
 * Central do Parceiro · Checklist de documentação — SOMENTE LEITURA.
 * Quem controla o checklist (criar itens, marcar "em mãos") é o ADM,
 * na ficha de Deadline do projeto. O colaborador apenas visualiza.
 * GET → itens de case_checklist dos casos dos clientes atribuídos
 */

async function resolveParceiro(req: Request) {
  const cookie = req.headers.get("cookie") || "";
  const m = cookie.match(/ngt_parceiros=([a-f0-9]{40})/);
  if (!m) return null;
  const admin = createAdminClient();
  const { data } = await admin.from("parceiros_codigos").select("id, nome, ativo").eq("cookie_hash", m[1]).maybeSingle();
  if (!data || !data.ativo) return null;
  return { admin, parceiro: data };
}

const TOLERANTE = /does not exist|schema cache|relation|column/i;

async function casosDoParceiro(ctx: NonNullable<Awaited<ReturnType<typeof resolveParceiro>>>) {
  const { data: vinc } = await ctx.admin
    .from("parceiro_clientes").select("client_id").eq("parceiro_id", ctx.parceiro.id).limit(200);
  const clientIds = (vinc ?? []).map((v) => v.client_id as string);
  if (clientIds.length === 0) return [];
  const { data: casos } = await ctx.admin
    .from("client_cases")
    .select("id, titulo, client_id, client_profiles ( nome, empresa )")
    .in("client_id", clientIds)
    .neq("status", "arquivado")
    .limit(300);
  return casos ?? [];
}

export async function GET(req: Request) {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Indisponivel" }, { status: 503 });
  const ctx = await resolveParceiro(req);
  if (!ctx) return NextResponse.json({ error: "Nao autenticado" }, { status: 401 });

  const casos = await casosDoParceiro(ctx);
  if (casos.length === 0) return NextResponse.json({ itens: [] });

  const { data: itens, error } = await ctx.admin
    .from("case_checklist")
    .select("id, case_id, titulo, concluido, concluido_em, criado_em")
    .in("case_id", casos.map((c) => c.id))
    .order("criado_em", { ascending: true })
    .limit(500);
  if (error) {
    if (TOLERANTE.test(error.message)) return NextResponse.json({ itens: [], aviso: "Checklist indisponível (migration v27 pendente)." });
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const porCaso = new Map(casos.map((c) => {
    const cp = c.client_profiles as unknown as { nome: string; empresa: string | null } | null;
    return [c.id as string, { caso_titulo: c.titulo as string, cliente: cp?.empresa || cp?.nome || "Cliente" }];
  }));
  return NextResponse.json({
    itens: (itens ?? []).map((i) => ({
      id: i.id, case_id: i.case_id, titulo: i.titulo,
      concluido: i.concluido, concluido_em: i.concluido_em,
      ...(porCaso.get(i.case_id as string) ?? { caso_titulo: "Caso", cliente: "Cliente" }),
    })),
  });
}

// PATCH removido de propósito: o checklist é controlado pelo ADM.
// Colaborador que tentar marcar recebe 405 (método não permitido).
export function PATCH() {
  return NextResponse.json({ error: "O checklist é atualizado pela Arché (adm)." }, { status: 405 });
}
