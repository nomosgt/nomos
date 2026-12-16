import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { z } from "zod";

export const runtime = "nodejs";

const schema = z.object({
  nome: z.string().min(2).max(120),
  email: z.string().email().max(180),
  empresa: z.string().max(120).optional().or(z.literal("")),
  cnpj: z.string().max(20).optional().or(z.literal("")),
  cargo: z.string().max(80).optional().or(z.literal("")),
  telefone: z.string().max(30).optional().or(z.literal("")),
});

function gerarSenha(): string {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  let s = "";
  for (let i = 0; i < 12; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s + "#" + Math.floor(10 + Math.random() * 90);
}

export async function POST(req: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase não configurado" }, { status: 503 });
  }

  // Verifica admin via session
  const supabase = await createClient();
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  const { data: prof } = await supabase
    .from("admin_profiles")
    .select("user_id")
    .eq("user_id", u.user.id)
    .maybeSingle();
  if (!prof) return NextResponse.json({ error: "Sem permissão" }, { status: 403 });

  // Parse
  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "JSON inválido" }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados inválidos", issues: parsed.error.flatten().fieldErrors }, { status: 422 });
  }
  const d = parsed.data;

  const admin = createAdminClient();

  // 1) cria user no Supabase Auth com senha temporária e confirma email
  const senha = gerarSenha();
  const { data: created, error: cErr } = await admin.auth.admin.createUser({
    email: d.email,
    password: senha,
    email_confirm: true,
    user_metadata: { nome: d.nome, empresa: d.empresa || null },
  });
  if (cErr || !created.user) {
    return NextResponse.json(
      { error: cErr?.message?.includes("already") ? "Já existe usuário com esse e-mail." : (cErr?.message || "Erro criando usuário") },
      { status: 409 },
    );
  }

  // 2) insere no client_profiles
  const { error: pErr } = await admin
    .from("client_profiles")
    .insert({
      user_id: created.user.id,
      nome: d.nome,
      empresa: d.empresa || null,
      cnpj: d.cnpj?.replace(/\D/g, "") || null,
      cargo: d.cargo || null,
      telefone: d.telefone || null,
    });
  if (pErr) {
    await admin.auth.admin.deleteUser(created.user.id);
    return NextResponse.json({ error: pErr.message }, { status: 500 });
  }

  return NextResponse.json({
    user_id: created.user.id,
    email: d.email,
    temp_password: senha,
  });
}

/**
 * PATCH { user_id, status } — muda o status do cliente na lista.
 */
const statusSchema = z.object({
  user_id: z.string().uuid(),
  status: z.enum(["em_analise", "ativo", "pausado", "suspenso", "finalizado", "inadimplente"]),
});

export async function PATCH(req: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase não configurado" }, { status: 503 });
  }
  const supabase = await createClient();
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  const { data: prof } = await supabase
    .from("admin_profiles").select("user_id").eq("user_id", u.user.id).maybeSingle();
  if (!prof) return NextResponse.json({ error: "Sem permissão" }, { status: 403 });

  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "JSON inválido" }, { status: 400 }); }
  const parsed = statusSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos" }, { status: 422 });

  const admin = createAdminClient();
  const { error } = await admin
    .from("client_profiles")
    .update({ status: parsed.data.status })
    .eq("user_id", parsed.data.user_id);
  if (error) {
    if (/check constraint|client_profiles_status_check/i.test(error.message)) {
      return NextResponse.json(
        { error: "Esse status ainda não existe no banco — rode o SQL do status-cliente-v28 no Supabase." },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

/**
 * DELETE ?user_id=<uuid> — exclui o cliente POR COMPLETO:
 * arquivos do bucket, e o deleteUser derruba em cascata perfil, casos,
 * documentos, mensagens, checklist, aprovações etc. (FKs on delete cascade).
 * Libera o e-mail para recriar o cadastro na hora.
 */
export async function DELETE(req: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase não configurado" }, { status: 503 });
  }
  const supabase = await createClient();
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  const { data: prof } = await supabase
    .from("admin_profiles").select("user_id").eq("user_id", u.user.id).maybeSingle();
  if (!prof) return NextResponse.json({ error: "Sem permissão" }, { status: 403 });

  const { searchParams } = new URL(req.url);
  const userId = searchParams.get("user_id");
  if (!userId || !/^[0-9a-f-]{36}$/i.test(userId)) {
    return NextResponse.json({ error: "user_id obrigatório" }, { status: 400 });
  }
  if (userId === u.user.id) {
    return NextResponse.json({ error: "Não é possível excluir a própria conta" }, { status: 422 });
  }

  const admin = createAdminClient();
  const { data: perfil } = await admin
    .from("client_profiles").select("user_id, nome, empresa").eq("user_id", userId).maybeSingle();
  if (!perfil) return NextResponse.json({ error: "Cliente não encontrado" }, { status: 404 });

  // arquivos no bucket (as linhas caem por cascade; o storage não)
  let arquivosRemovidos = 0;
  try {
    const { data: casos } = await admin.from("client_cases").select("id").eq("client_id", userId).limit(500);
    const caseIds = (casos ?? []).map((c) => c.id as string);
    if (caseIds.length > 0) {
      const { data: docs } = await admin
        .from("case_documents").select("storage_path").in("case_id", caseIds).limit(1000);
      const paths = (docs ?? []).map((d) => d.storage_path as string).filter(Boolean);
      if (paths.length > 0) {
        const { data: rem } = await admin.storage.from("case-documents").remove(paths);
        arquivosRemovidos = rem?.length ?? 0;
      }
    }
  } catch { /* storage é melhor-esforço; as linhas caem por cascade */ }

  const { error: dErr } = await admin.auth.admin.deleteUser(userId);
  if (dErr) return NextResponse.json({ error: dErr.message }, { status: 500 });

  return NextResponse.json({ ok: true, excluido: perfil.empresa || perfil.nome, arquivos_removidos: arquivosRemovidos });
}
