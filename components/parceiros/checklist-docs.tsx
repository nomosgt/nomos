"use client";

/**
 * Checklist de documentação (criado pelo adm) — o colaborador marca
 * "documento em mãos" com um toque. Agrupado por cliente/caso.
 */

import { useCallback, useEffect, useState } from "react";
import { CheckSquare, Square, Loader2, ClipboardList } from "lucide-react";

type Item = {
  id: string; case_id: string; titulo: string;
  concluido: boolean; concluido_em: string | null;
  caso_titulo: string; cliente: string;
};

export function ChecklistDocs() {
  const [itens, setItens] = useState<Item[] | null>(null);
  const [agindo, setAgindo] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const r = await fetch("/api/parceiros/checklist", { cache: "no-store" });
      const j = await r.json();
      setItens(j.itens || []);
    } catch { setItens([]); }
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  async function alternar(i: Item) {
    setAgindo(i.id);
    try {
      const r = await fetch("/api/parceiros/checklist", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: i.id, concluido: !i.concluido }),
      });
      if (r.ok) setItens((xs) => (xs || []).map((x) => x.id === i.id ? { ...x, concluido: !i.concluido } : x));
    } finally { setAgindo(null); }
  }

  if (itens === null || itens.length === 0) return null; // sem checklist, sem ruído

  const grupos = new Map<string, Item[]>();
  for (const i of itens) {
    const k = `${i.cliente} · ${i.caso_titulo}`;
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k)!.push(i);
  }
  const pendentes = itens.filter((i) => !i.concluido).length;

  return (
    <section className="mb-8 bg-[color:var(--color-background)] border border-[color:var(--color-hairline)] p-6">
      <div className="flex items-center justify-between gap-3 mb-1">
        <h3 className="flex items-center gap-2 font-serif text-lg text-[color:var(--color-ink)]">
          <ClipboardList className="w-4 h-4 text-[color:var(--color-brand)]" /> Checklist de documentação
        </h3>
        <span className="font-mono text-[11px] text-[color:var(--color-ink-faint)]">
          {pendentes === 0 ? "tudo em mãos" : `${pendentes} pendente(s)`}
        </span>
      </div>
      <p className="text-[12.5px] text-[color:var(--color-ink-muted)] mb-4">
        Lista montada pela Arché. Marque assim que o documento estiver em mãos.
      </p>
      <div className="space-y-5">
        {[...grupos.entries()].map(([k, lista]) => (
          <div key={k}>
            <div className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-[color:var(--color-ink-faint)] mb-2">{k}</div>
            <div className="space-y-1.5">
              {lista.map((i) => (
                <button
                  key={i.id}
                  type="button"
                  disabled={agindo === i.id}
                  onClick={() => void alternar(i)}
                  className="flex w-full items-start gap-2.5 text-left px-2 py-1.5 hover:bg-[color:var(--color-paper)] transition-colors disabled:opacity-60"
                >
                  {agindo === i.id
                    ? <Loader2 className="mt-0.5 w-4 h-4 flex-none animate-spin text-[color:var(--color-ink-faint)]" />
                    : i.concluido
                      ? <CheckSquare className="mt-0.5 w-4 h-4 flex-none text-emerald-600" />
                      : <Square className="mt-0.5 w-4 h-4 flex-none text-[color:var(--color-ink-faint)]" />}
                  <span className={`text-[13.5px] ${i.concluido ? "line-through text-[color:var(--color-ink-faint)]" : "text-[color:var(--color-ink)]"}`}>
                    {i.titulo}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
