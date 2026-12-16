"use client";

/**
 * Checklist de documentação — SOMENTE LEITURA para o colaborador.
 * Quem registra "documento em mãos" é o ADM (ficha de Deadline do projeto);
 * aqui o colaborador acompanha o que já chegou e o que segue pendente.
 */

import { useEffect, useState } from "react";
import { CheckSquare, Square, ClipboardList } from "lucide-react";

type Item = {
  id: string; case_id: string; titulo: string;
  concluido: boolean; concluido_em: string | null;
  caso_titulo: string; cliente: string;
};

export function ChecklistDocs() {
  const [itens, setItens] = useState<Item[] | null>(null);

  useEffect(() => {
    void fetch("/api/parceiros/checklist", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setItens(j.itens || []))
      .catch(() => setItens([]));
  }, []);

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
        Controlado pela Arché: ✓ = documento já em mãos. Os pendentes ainda
        aguardam o cliente — cobre pelos canais de sempre se puder ajudar.
      </p>
      <div className="space-y-5">
        {[...grupos.entries()].map(([k, lista]) => (
          <div key={k}>
            <div className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-[color:var(--color-ink-faint)] mb-2">{k}</div>
            <div className="space-y-1.5">
              {lista.map((i) => (
                <div key={i.id} className="flex items-start gap-2.5 px-2 py-1.5">
                  {i.concluido
                    ? <CheckSquare className="mt-0.5 w-4 h-4 flex-none text-emerald-600" />
                    : <Square className="mt-0.5 w-4 h-4 flex-none text-[color:var(--color-ink-faint)]" />}
                  <span className={`text-[13.5px] ${i.concluido ? "line-through text-[color:var(--color-ink-faint)]" : "text-[color:var(--color-ink)]"}`}>
                    {i.titulo}
                  </span>
                  {i.concluido && i.concluido_em && (
                    <span className="ml-auto font-mono text-[10.5px] text-[color:var(--color-ink-faint)] whitespace-nowrap">
                      {new Date(i.concluido_em).toLocaleDateString("pt-BR")}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
