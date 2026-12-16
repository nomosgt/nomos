"use client";

/**
 * Clientes atribuídos — checkbox por cliente, dentro do cartão do
 * colaborador na Central de Comando. Salvar grava o vínculo e o
 * colaborador passa a ver (só) esses clientes na Central dele.
 * Usa as mesmas APIs da atribuição validada na bateria E2E.
 */

import { useCallback, useEffect, useState } from "react";
import { Users, Check, Loader2 } from "lucide-react";

type Cli = { user_id: string; nome: string; empresa: string | null; atribuido: boolean };

export function ClientesAtribuidos({ parceiroId }: { parceiroId: string }) {
  const [clientes, setClientes] = useState<Cli[] | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [mudou, setMudou] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const r = await fetch(`/api/admin/parceiros/tarefas?parceiro_id=${parceiroId}`, { cache: "no-store" });
      if (!r.ok) { setClientes([]); return; }
      const j = await r.json();
      setClientes(j.clientes ?? []);
    } catch { setClientes([]); }
  }, [parceiroId]);
  useEffect(() => { void carregar(); }, [carregar]);

  async function salvar() {
    if (!clientes) return;
    setSalvando(true); setMsg(null);
    try {
      const ids = clientes.filter((c) => c.atribuido).map((c) => c.user_id);
      const r = await fetch("/api/admin/parceiros/tarefas", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ parceiro_id: parceiroId, client_ids: ids }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setMsg(j.error || "Falha ao salvar."); return; }
      setMudou(false);
      setMsg(`✓ ${ids.length} cliente(s) atribuído(s) — o colaborador já vê na Central.`);
    } catch { setMsg("Erro de conexão."); }
    finally { setSalvando(false); }
  }

  if (clientes === null) return null;

  return (
    <div className="mt-5">
      <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[color:var(--color-ink-muted)] mb-2 flex items-center gap-1.5">
        <Users className="w-3 h-3" /> Clientes atribuídos ({clientes.filter((c) => c.atribuido).length})
      </div>
      {clientes.length === 0 ? (
        <p className="text-[12px] text-[color:var(--color-ink-faint)]">Nenhum cliente cadastrado ainda.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {clientes.map((c) => (
              <label
                key={c.user_id}
                className={`inline-flex items-center gap-2 cursor-pointer border px-3 py-1.5 text-[12.5px] transition-colors ${
                  c.atribuido
                    ? "border-[color:var(--color-brand)] bg-[color:var(--color-brand)]/5 text-[color:var(--color-ink)]"
                    : "border-[color:var(--color-hairline)] text-[color:var(--color-ink-muted)] hover:border-[color:var(--color-ink)]"
                }`}
              >
                <input
                  type="checkbox"
                  className="w-3.5 h-3.5 accent-[color:var(--color-brand)]"
                  checked={c.atribuido}
                  onChange={() => { setMudou(true); setMsg(null); setClientes((prev) => (prev ?? []).map((x) => x.user_id === c.user_id ? { ...x, atribuido: !x.atribuido } : x)); }}
                />
                {c.empresa || c.nome}
              </label>
            ))}
          </div>
          <div className="mt-2.5 flex items-center gap-3">
            <button
              type="button"
              disabled={salvando || !mudou}
              onClick={() => void salvar()}
              className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#0f1240] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#3a40c9] disabled:opacity-40"
            >
              {salvando ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} Salvar atribuições
            </button>
            {msg && <span className={`text-[12px] ${msg.startsWith("✓") ? "text-emerald-700" : "text-rose-700"}`}>{msg}</span>}
          </div>
        </>
      )}
    </div>
  );
}
