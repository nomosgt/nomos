import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { z } from "zod";

export const runtime = "nodejs";

/**
 * Central do Parceiro · Checklist de documentação (criado pelo adm).
 * GET   → itens de case_checklist dos casos dos clientes atribuídos
 *         (agrupáveis por cliente/caso no front)
 * PATCH { id, concluido } → marca "documento em mãos" / volta a pendente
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

const patchSchema = z.object({ id: z.string().uuid(), concluido: z.boolean() });

export async function PATCH(req: Request) {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Indisponivel" }, { status: 503 });
  const ctx = await resolveParceiro(req);
  if (!ctx) return NextResponse.json({ error: "Nao autenticado" }, { status: 401 });

  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "JSON invalido" }, { status: 400 }); }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Payload invalido" }, { status: 422 });

  // o item precisa pertencer a um caso de cliente atribuído a este colaborador
  const casos = await casosDoParceiro(ctx);
  const { data: item } = await ctx.admin
    .from("case_checklist").select("id, case_id").eq("id", parsed.data.id).maybeSingle();
  if (!item || !casos.some((c) => c.id === item.case_id)) {
    return NextResponse.json({ error: "Item não encontrado para os seus clientes" }, { status: 404 });
  }

  const { error } = await ctx.admin
    .from("case_checklist")
    .update({ concluido: parsed.data.concluido, concluido_em: parsed.data.concluido ? new Date().toISOString() : null })
    .eq("id", parsed.data.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
