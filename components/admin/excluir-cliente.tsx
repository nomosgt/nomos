"use client";

/**
 * Exclusão de cliente pelo adm — botão de perigo com confirmação pelo nome.
 * Remove login, perfil, casos e arquivos; libera o e-mail pra recriar na hora.
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2, Loader2 } from "lucide-react";

export function ExcluirCliente({ userId, nome }: { userId: string; nome: string }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [digitado, setDigitado] = useState("");
  const [agindo, setAgindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function excluir() {
    setErro(null); setAgindo(true);
    try {
      const r = await fetch(`/api/admin/clientes?user_id=${userId}`, { method: "DELETE" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErro(j.error || "Falha ao excluir."); return; }
      router.push("/admin/clientes");
      router.refresh();
    } catch { setErro("Erro de conexão."); }
    finally { setAgindo(false); }
  }

  if (!aberto) {
    return (
      <button
        type="button"
        onClick={() => { setAberto(true); setDigitado(""); }}
        className="inline-flex items-center gap-2 px-4 py-2 text-[12px] font-mono uppercase tracking-[0.2em] border border-rose-300 text-rose-700 hover:bg-rose-50 transition-colors"
      >
        <Trash2 className="w-3.5 h-3.5" /> Excluir cliente
      </button>
    );
  }

  return (
    <div className="w-full max-w-md border border-rose-300 bg-rose-50 p-4">
      <p className="text-[13px] text-rose-900 mb-1 font-semibold">
        Excluir {nome}? Isso apaga login, casos, mensagens e arquivos — sem volta.
      </p>
      <p className="text-[12px] text-rose-800 mb-3">
        O e-mail fica livre pra criar outro cadastro. Digite <strong>{nome}</strong> pra confirmar.
      </p>
      <input
        className="w-full rounded-[8px] border border-rose-300 bg-white px-3 py-2 text-[13px] outline-none focus:border-rose-600"
        value={digitado}
        onChange={(e) => setDigitado(e.target.value)}
        placeholder={nome}
      />
      {erro && <p className="mt-2 text-[12px] text-rose-700">{erro}</p>}
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={agindo || digitado.trim() !== nome}
          onClick={() => void excluir()}
          className="inline-flex items-center gap-1.5 rounded-[8px] bg-rose-700 px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-rose-800 disabled:opacity-40"
        >
          {agindo ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />} Excluir definitivamente
        </button>
        <button
          type="button"
          onClick={() => setAberto(false)}
          className="rounded-[8px] border border-[#dedbd3] bg-white px-4 py-2 text-[12.5px] font-semibold text-[#14173d]"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
