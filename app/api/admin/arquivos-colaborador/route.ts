import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const runtime = "nodejs";

/**
 * Admin → envia documento DIRETO ao drive de um colaborador específico.
 * O arquivo cai na pasta exclusiva dele (bucket "parceiros"/<id>/), então
 * só aquele colaborador vê — nada se mistura entre colaboradores.
 * POST multipart/form-data { file, parceiro_id }
 */

const BUCKET = "parceiros";
const MAX_BYTES = 15 * 1024 * 1024;
const TIPOS_OK = [
  "application/pdf", "image/png", "image/jpeg", "image/webp",
  "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv", "text/plain", "application/zip",
];

export async function POST(req: Request) {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Indisponível" }, { status: 503 });

  const supabase = await createClient();
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  const { data: prof } = await supabase
    .from("admin_profiles").select("user_id").eq("user_id", u.user.id).maybeSingle();
  if (!prof) return NextResponse.json({ error: "Sem permissão" }, { status: 403 });

  let form: FormData;
  try { form = await req.formData(); } catch { return NextResponse.json({ error: "FormData inválido" }, { status: 400 }); }
  const file = form.get("file");
  const parceiroId = String(form.get("parceiro_id") || "");
  if (!(file instanceof File)) return NextResponse.json({ error: "Arquivo obrigatório" }, { status: 422 });
  if (!/^[0-9a-f-]{36}$/i.test(parceiroId)) return NextResponse.json({ error: "Escolha o colaborador" }, { status: 422 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Arquivo acima de 15MB" }, { status: 413 });
  if (file.type && !TIPOS_OK.includes(file.type)) {
    return NextResponse.json({ error: "Tipo não permitido. Use PDF, imagem, Word, Excel, CSV, TXT ou ZIP." }, { status: 415 });
  }

  const admin = createAdminClient();
  const { data: colab } = await admin
    .from("parceiros_codigos").select("id, nome, ativo").eq("id", parceiroId).maybeSingle();
  if (!colab || !colab.ativo) return NextResponse.json({ error: "Colaborador não encontrado ou inativo" }, { status: 404 });

  const safeName = file.name.replace(/[^\w.\-()]+/g, "_").slice(0, 120);
  const path = `${colab.id}/${Date.now()}-${safeName}`;
  const buf = Buffer.from(await file.arrayBuffer());
  const { error } = await admin.storage
    .from(BUCKET)
    .upload(path, buf, { contentType: file.type || "application/octet-stream" });
  if (error) {
    const hint = error.message.includes("Bucket not found")
      ? "Bucket 'parceiros' não existe — rode o SQL do financeiro-v3."
      : "Falha no upload.";
    return NextResponse.json({ error: hint }, { status: 500 });
  }

  // avisa o colaborador (tolerante — tabela pode não existir)
  await admin.from("notificacoes").upsert({
    destinatario_tipo: "parceiro", destinatario_id: colab.id,
    evento: "arquivo_novo", titulo: "Novo documento da Arché",
    corpo: `A Arché enviou "${file.name}" para o seu drive.`,
    dedup_key: `arquivo:${path}`,
  }, { onConflict: "dedup_key", ignoreDuplicates: true }).then(() => {}, () => {});

  return NextResponse.json({ ok: true, path, nome: file.name, colaborador: colab.nome });
}
