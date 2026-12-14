import Link from "next/link";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { PageHeader } from "@/components/shell/proto-ui";
import { DeadlineProjetos } from "@/components/admin/deadline-projetos";
import { DeadlineEquipe } from "@/components/admin/deadline-equipe";

export const dynamic = "force-dynamic";

/**
 * Admin · Deadline — duas camadas claras:
 * 1) EQUIPE: prazos por colaborador (criar, adiar, concluir — tudo inline);
 * 2) PROJETOS: etapas, pendências documentais e visibilidade (protótipo).
 */
export default function DeadlinePage() {
  if (!isSupabaseConfigured()) return null;
  return (
    <div>
      <PageHeader
        eyebrow="Gestão / Deadline"
        title="Deadline da equipe e dos"
        em="projetos"
        sub="Crie e acompanhe os prazos de cada colaborador aqui mesmo; abaixo, as etapas de cada projeto."
        actions={
          <Link
            href="/admin/relatorios"
            className="inline-flex h-[38px] items-center gap-2 rounded-[9px] border border-[#dedbd3] bg-white px-4 text-[13px] font-semibold text-[#14173d] transition-colors hover:border-[#0f1240]"
          >
            ↓ Relatório
          </Link>
        }
      />

      {/* 1) prazos da equipe — criar/adiar/concluir inline */}
      <DeadlineEquipe />

      {/* 2) etapas por projeto */}
      <div className="mt-6">
        <DeadlineProjetos />
      </div>
    </div>
  );
}
