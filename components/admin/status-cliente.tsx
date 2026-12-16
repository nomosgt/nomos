"use client";

/**
 * Status do cliente editável direto na lista — badge que é um select.
 * Em análise · Ativo · Suspenso (+ legados pausado/finalizado/inadimplente).
 */

import { useState } from "react";
import { Loader2 } from "lucide-react";

const OPCOES: { v: string; label: string; cls: string }[] = [
  { v: "em_analise", label: "Em análise", cls: "bg-amber-100 text-amber-800" },
  { v: "ativo", label: "Ativo", cls: "bg-emerald-100 text-emerald-800" },
  { v: "suspenso", label: "Suspenso", cls: "bg-rose-100 text-rose-800" },
];
const LEGADOS: Record<string, { label: string; cls: string }> = {
  pausado: { label: "Pausado", cls: "bg-amber-100 text-amber-800" },
  finalizado: { label: "Finalizado", cls: "bg-gray-200 text-gray-700" },
  inadimplente: { label: "Inadimplente", cls: "bg-red-100 text-red-700" },
};

export function StatusCliente({ userId, inicial }: { userId: string; inicial: string }) {
  const [status, setStatus] = useState(inicial);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const atual = OPCOES.find((o) => o.v === status) ||
    (LEGADOS[status] ? { v: status, ...LEGADOS[status] } : { v: status, label: status, cls: "bg-gray-100 text-gray-700" });

  async function mudar(novo: string) {
    if (novo === status) return;
    const anterior = status;
    setStatus(novo); setSalvando(true); setErro(null);
    try {
      const r = await fetch("/api/admin/clientes", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: userId, status: novo }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setStatus(anterior); setErro(j.error || "Falha ao salvar."); }
    } catch { setStatus(anterior); setErro("Erro de conexão."); }
    finally { setSalvando(false); }
  }

  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`relative inline-flex items-center px-1 py-0.5 ${atual.cls}`}>
        <select
          value={OPCOES.some((o) => o.v === status) ? status : status}
          disabled={salvando}
          onChange={(e) => void mudar(e.target.value)}
          title="Mudar status do cliente"
          className="appearance-none bg-transparent pr-4 pl-1 text-[10px] font-mono uppercase tracking-wider cursor-pointer outline-none disabled:opacity-60"
        >
          {OPCOES.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}
          {LEGADOS[status] && <option value={status}>{LEGADOS[status].label}</option>}
        </select>
        <svg className="pointer-events-none absolute right-1 h-2.5 w-2.5 opacity-60" viewBox="0 0 10 6" fill="none">
          <path d="M1 1l4 4 4-4" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </span>
      {salvando && <Loader2 className="w-3 h-3 animate-spin text-[color:var(--color-ink-faint)]" />}
      {erro && <span className="text-[10px] text-rose-700" title={erro}>!</span>}
    </span>
  );
}
