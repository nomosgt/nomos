import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MessageCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatBRL } from "@/lib/utils";
import { ClientePainel } from "@/components/admin/cliente-painel";
import { ClienteDocsAprovacoes } from "@/components/admin/cliente-docs-aprovacoes";
import { FinanceiroCaso } from "@/components/admin/financeiro-caso";
import { ClienteCadastro } from "@/components/admin/cliente-cadastro";
import { EmpresaDados } from "@/components/admin/empresa-dados";
import { ExcluirCliente } from "@/components/admin/excluir-cliente";
import { Wallet, Building2, BarChart3 } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function ClienteDetalhe({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const { tab } = await searchParams;
  const initialTab = tab === "msgs" || tab === "updates" ? tab : "casos";
  const supabase = await createClient();

  const [cli, casos, msgs] = await Promise.all([
    supabase.from("client_profiles").select("*").eq("user_id", id).maybeSingle(),
    supabase.from("client_cases").select("*").eq("client_id", id).order("created_at", { ascending: false }),
    supabase
      .from("case_messages")
      .select("*")
      .eq("client_id", id)
      .order("created_at", { ascending: true }),
  ]);

  if (!cli.data) notFound();
  const cliente = cli.data;

  // e-mail de login (auth) — somente leitura no cadastro
  let email: string | null = null;
  try {
    const adminCli = createAdminClient();
    const { data: authUser } = await adminCli.auth.admin.getUserById(id);
    email = authUser.user?.email ?? null;
  } catch { /* indisponível */ }

  // WhatsApp só com telefone REAL do cadastro (com DDI 55 garantido)
  const digitos = (cliente.telefone || "").replace(/\D/g, "");
  const telefoneWpp = digitos.length >= 10 ? (digitos.startsWith("55") ? digitos : `55${digitos}`) : null;

  return (
    <div className="space-y-8 max-w-5xl">
      <Link href="/admin/clientes" className="inline-flex items-center gap-2 text-[12px] font-mono uppercase tracking-[0.2em] text-[color:var(--color-ink-muted)] hover:text-[color:var(--color-ink)]">
        <ArrowLeft className="w-3 h-3" /> Clientes
      </Link>

      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-serif text-3xl lg:text-4xl tracking-tight mb-1">{cliente.nome}</h1>
          <p className="text-[14px] text-[color:var(--color-ink-muted)]">
            {cliente.empresa || "—"}
            {cliente.cnpj && <span className="font-mono ml-3 text-[12px]">{cliente.cnpj}</span>}
          </p>
        </div>
        <div className="text-right">
          <div className="font-mono text-[10px] uppercase tracking-[0.25em] text-[color:var(--color-ink-muted)] mb-1">
            Caixa recuperado
          </div>
          <div className="font-mono text-2xl text-[color:var(--color-brand)]">
            {formatBRL(Number(cliente.caixa_recuperado_total))}
          </div>
        </div>
      </div>

      <div className="border border-[color:var(--color-hairline)] bg-[color:var(--color-paper)] p-6">
        <h3 className="flex items-center gap-2 font-serif text-lg mb-4">
          <Building2 className="w-4 h-4 text-[color:var(--color-brand)]" /> Cadastro da empresa
        </h3>
        <ClienteCadastro perfil={{ ...cliente, email }} />
      </div>

      <ClienteDocsAprovacoes
        clienteId={id}
        casos={(casos.data || []).map((c) => ({ id: c.id, titulo: c.titulo }))}
      />

      <ClientePainel
        clienteId={id}
        clienteInicial={cliente}
        casosIniciais={casos.data || []}
        mensagensIniciais={msgs.data || []}
        initialTab={initialTab}
      />

      {(casos.data || []).length > 0 && (
        <div className="border border-[color:var(--color-hairline)] bg-[color:var(--color-paper)] p-6">
          <h3 className="flex items-center gap-2 font-serif text-lg mb-4">
            <Wallet className="w-4 h-4 text-[color:var(--color-brand)]" /> Financeiro do caso
          </h3>
          <FinanceiroCaso casos={(casos.data || []).map((c) => ({ id: c.id, titulo: c.titulo }))} />
        </div>
      )}

      <div className="border border-[color:var(--color-hairline)] bg-[color:var(--color-paper)] p-6">
        <h3 className="flex items-center gap-2 font-serif text-lg mb-1">
          <BarChart3 className="w-4 h-4 text-[color:var(--color-brand)]" /> Inteligência Empresarial
        </h3>
        <p className="text-[12px] text-[color:var(--color-ink-muted)] mb-4">
          Faturamento e dados econômicos da empresa — rastreáveis, com origem e validação. Separado do livro tributário.
        </p>
        <EmpresaDados clienteId={id} />
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[color:var(--color-hairline)]">
        {telefoneWpp ? (
          <Link
            href={`https://wa.me/${telefoneWpp}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 text-[12px] font-mono uppercase tracking-[0.2em] bg-[#25D366] text-white hover:-translate-y-0.5 transition-transform"
          >
            <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
          </Link>
        ) : (
          <span className="inline-flex items-center gap-2 px-4 py-2 text-[12px] font-mono uppercase tracking-[0.2em] border border-dashed border-[color:var(--color-hairline)] text-[color:var(--color-ink-faint)]">
            <MessageCircle className="w-3.5 h-3.5" /> Sem telefone — edite o cadastro acima
          </span>
        )}
        {email ? (
          <a
            href={`mailto:${email}`}
            className="inline-flex items-center gap-2 px-4 py-2 text-[12px] font-mono uppercase tracking-[0.2em] border border-[color:var(--color-hairline)] hover:border-[color:var(--color-ink)]"
          >
            E-mail · {email}
          </a>
        ) : (
          <span className="inline-flex items-center gap-2 px-4 py-2 text-[12px] font-mono uppercase tracking-[0.2em] border border-dashed border-[color:var(--color-hairline)] text-[color:var(--color-ink-faint)]">
            E-mail indisponível
          </span>
        )}
        <div className="ml-auto">
          <ExcluirCliente userId={id} nome={cliente.empresa || cliente.nome} />
        </div>
      </div>
    </div>
  );
}
