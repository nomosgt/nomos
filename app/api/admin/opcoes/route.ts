import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const runtime = "nodejs";

/** Opções leves p/ as Ações Rápidas do painel: clientes, colaboradores e casos. */

async function requireAdmin() {
  const supabase = await createClient();
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;
  const { data: prof } = await supabase.from("admin_profiles").select("user_id").eq("user_id", u.user.id).maybeSingle();
  return prof ? u.user : null;
}

export async function GET() {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Indisponivel" }, { status: 503 });
  if (!(await requireAdmin())) return NextResponse.json({ error: "Sem permissao" }, { status: 403 });
  const admin = createAdminClient();
  const [clientes, colaboradores, casos] = await Promise.all([
    admin.from("client_profiles").select("user_id, nome, empresa").order("nome"),
    admin.from("parceiros_codigos").select("id, nome").eq("ativo", true).order("nome"),
    admin.from("client_cases").select("id, titulo, client_id").neq("status", "arquivado").order("created_at", { ascending: false }).limit(200),
  ]);
  return NextResponse.json({
    clientes: clientes.data ?? [],
    colaboradores: colaboradores.data ?? [],
    casos: casos.data ?? [],
  });
}
