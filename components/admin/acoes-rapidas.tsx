"use client";

/**
 * Ações rápidas — o dia-a-dia do Éverton em 1 clique, direto do Painel:
 * Enviar documento · Nova demanda · Publicar atualização · Mensagem.
 * Cada ação abre um mini-formulário (2-3 campos) e usa as APIs reais.
 */

import { useEffect, useRef, useState } from "react";
import { Upload, ListTodo, Megaphone, MessageCircle, X, Check, Loader2 } from "lucide-react";

type Opcoes = {
  clientes: { user_id: string; nome: string; empresa: string | null }[];
  colaboradores: { id: string; nome: string }[];
  casos: { id: string; titulo: string; client_id: string }[];
};

type Acao = "doc" | "demanda" | "atualizacao" | "mensagem" | null;

const inp = "w-full rounded-[9px] border border-[#dedbd3] bg-white px-3.5 py-2.5 text-[13.5px] text-[#14173d] outline-none focus:border-[#0f1240]";

export function AcoesRapidas() {
  const [op, setOp] = useState<Opcoes | null>(null);
  const [acao, setAcao] = useState<Acao>(null);
  const [cliente, setCliente] = useState("");
  const [casoId, setCasoId] = useState("");
  const [colab, setColab] = useState("");
  const [titulo, setTitulo] = useState("");
  const [texto, setTexto] = useState("");
  const [prazo, setPrazo] = useState("");
  const [visib, setVisib] = useState<"cliente" | "interno">("cliente");
  const [destino, setDestino] = useState<"caso" | "colab">("caso");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [feito, setFeito] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void fetch("/api/admin/opcoes", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setOp(j.clientes ? j : { clientes: [], colaboradores: [], casos: [] }))
      .catch(() => setOp({ clientes: [], colaboradores: [], casos: [] }));
  }, []);

  function abrir(a: Exclude<Acao, null>) {
    setAcao(a); setFeito(null); setErro(null);
    setCliente(""); setCasoId(""); setColab(""); setTitulo(""); setTexto(""); setPrazo(""); setArquivo(null); setVisib("cliente"); setDestino("caso");
  }
  const casosDoCliente = (op?.casos || []).filter((c) => !cliente || c.client_id === cliente);

  async function enviar() {
    setErro(null); setEnviando(true);
    try {
      let r: Response;
      if (acao === "doc" && destino === "colab") {
        if (!colab || !arquivo) { setErro("Escolha o colaborador e o arquivo."); return; }
        const fd = new FormData();
        fd.set("file", arquivo); fd.set("parceiro_id", colab);
        r = await fetch("/api/admin/arquivos-colaborador", { method: "POST", body: fd });
      } else if (acao === "doc") {
        if (!casoId || !arquivo) { setErro("Escolha o caso e o arquivo."); return; }
        const fd = new FormData();
        fd.set("file", arquivo); fd.set("case_id", casoId); fd.set("visibilidade", visib); fd.set("categoria", "geral");
        r = await fetch("/api/admin/clientes/documentos", { method: "POST", body: fd });
      } else if (acao === "demanda") {
        if (!colab || titulo.trim().length < 3) { setErro("Escolha o colaborador e dê um título."); return; }
        r = await fetch("/api/admin/atividades", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            titulo: titulo.trim(), parceiro_id: colab,
            client_id: cliente || null, case_id: casoId || null,
            prioridade: "media", prazo: prazo ? new Date(prazo).toISOString() : null,
            visivel_cliente: false, descricao: texto.trim() || null,
          }),
        });
      } else if (acao === "atualizacao") {
        if (!casoId || titulo.trim().length < 3 || texto.trim().length < 3) { setErro("Caso, título e texto são obrigatórios."); return; }
        r = await fetch("/api/admin/parceiros", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ case_id: casoId, titulo: titulo.trim(), corpo: texto.trim() }),
        });
      } else {
        if (!cliente || texto.trim().length < 1) { setErro("Escolha o cliente e escreva a mensagem."); return; }
        const fd = new FormData();
        fd.set("client_id", cliente); fd.set("conteudo", texto.trim());
        r = await fetch("/api/admin/mensagens", { method: "POST", body: fd });
      }
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErro(j.error || "Falha ao enviar."); return; }
      setFeito(
        acao === "doc" && destino === "colab" ? "Documento entregue no drive do colaborador." :
        acao === "doc" ? "Documento enviado." :
        acao === "demanda" ? "Demanda criada e enviada ao colaborador." :
        acao === "atualizacao" ? "Atualização publicada na Sala do cliente." :
        "Mensagem enviada.",
      );
      setTimeout(() => setAcao(null), 1200);
    } catch { setErro("Erro de conexão."); }
    finally { setEnviando(false); }
  }

  const BOTOES: { a: Exclude<Acao, null>; rotulo: string; icone: React.ComponentType<{ size?: number }> }[] = [
    { a: "doc", rotulo: "Enviar documento", icone: Upload },
    { a: "demanda", rotulo: "Nova demanda", icone: ListTodo },
    { a: "atualizacao", rotulo: "Publicar atualização", icone: Megaphone },
    { a: "mensagem", rotulo: "Mensagem ao cliente", icone: MessageCircle },
  ];

  return (
    <div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {BOTOES.map((b) => (
          <button
            key={b.a}
            type="button"
            onClick={() => abrir(b.a)}
            className="flex items-center justify-center gap-2.5 rounded-[10px] border border-[#e9e6df] bg-white px-4 py-4 text-[13.5px] font-semibold text-[#0f1240] transition-all hover:-translate-y-0.5 hover:border-[#0f1240]"
          >
            <b.icone size={17} />
            {b.rotulo}
          </button>
        ))}
      </div>

      {acao && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(0,2,30,0.5)] p-4 backdrop-blur-sm" onClick={() => !enviando && setAcao(null)}>
          <div className="w-full max-w-md rounded-[12px] bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-serif text-[22px] text-[#0f1240]">{BOTOES.find((b) => b.a === acao)?.rotulo}</h3>
              <button type="button" className="text-[#8a8ca3] hover:text-[#0f1240]" onClick={() => setAcao(null)} aria-label="Fechar"><X size={18} /></button>
            </div>

            {feito ? (
              <div className="flex items-center gap-2.5 rounded-[10px] border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-[13.5px] text-emerald-800">
                <Check size={16} /> {feito}
              </div>
            ) : (
              <div className="space-y-3">
                {acao === "doc" && (
                  <div className="flex gap-2">
                    {([["caso", "Para o caso do cliente"], ["colab", "Para um colaborador"]] as const).map(([v, rot]) => (
                      <button key={v} type="button" onClick={() => setDestino(v)}
                        className={`flex-1 rounded-[9px] border px-3 py-2 text-[12.5px] font-semibold ${destino === v ? "border-[#0f1240] bg-[#0f1240] text-white" : "border-[#dedbd3] bg-white text-[#14173d]"}`}>
                        {rot}
                      </button>
                    ))}
                  </div>
                )}
                {((acao === "doc" && destino === "caso") || acao === "atualizacao" || acao === "mensagem" || acao === "demanda") && (
                  <select className={inp} value={cliente} onChange={(e) => { setCliente(e.target.value); setCasoId(""); }}>
                    <option value="">{acao === "demanda" ? "Cliente (opcional)…" : "Cliente…"}</option>
                    {(op?.clientes || []).map((c) => <option key={c.user_id} value={c.user_id}>{c.empresa || c.nome}</option>)}
                  </select>
                )}
                {((acao === "doc" && destino === "caso") || acao === "atualizacao" || acao === "demanda") && (
                  <select className={inp} value={casoId} onChange={(e) => setCasoId(e.target.value)}>
                    <option value="">{acao === "demanda" ? "Caso (opcional)…" : "Caso…"}</option>
                    {casosDoCliente.map((c) => <option key={c.id} value={c.id}>{c.titulo}</option>)}
                  </select>
                )}
                {(acao === "demanda" || (acao === "doc" && destino === "colab")) && (
                  <select className={inp} value={colab} onChange={(e) => setColab(e.target.value)}>
                    <option value="">{acao === "demanda" ? "Colaborador responsável…" : "Colaborador que receberá o documento…"}</option>
                    {(op?.colaboradores || []).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                  </select>
                )}
                {(acao === "demanda" || acao === "atualizacao") && (
                  <input className={inp} placeholder="Título *" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
                )}
                {acao === "demanda" && (
                  <input className={inp} type="datetime-local" value={prazo} onChange={(e) => setPrazo(e.target.value)} />
                )}
                {(acao === "atualizacao" || acao === "mensagem" || acao === "demanda") && (
                  <textarea className={inp} rows={3} placeholder={acao === "mensagem" ? "Mensagem *" : acao === "atualizacao" ? "Texto que o cliente verá *" : "Descrição (opcional)"} value={texto} onChange={(e) => setTexto(e.target.value)} />
                )}
                {acao === "doc" && (
                  <>
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="w-full rounded-[10px] border-2 border-dashed border-[#dedbd3] bg-[#faf9f6] px-4 py-6 text-center text-[13px] text-[#6b6e88] hover:border-[#0f1240]"
                    >
                      {arquivo ? <strong className="text-[#0f1240]">{arquivo.name}</strong> : "Clique para escolher o arquivo"}
                    </button>
                    <input ref={fileRef} type="file" className="hidden" onChange={(e) => setArquivo(e.target.files?.[0] || null)} />
                    {destino === "caso" && (
                      <div className="flex gap-2">
                        {(["cliente", "interno"] as const).map((v) => (
                          <button key={v} type="button" onClick={() => setVisib(v)}
                            className={`flex-1 rounded-[9px] border px-3 py-2 text-[12.5px] font-semibold ${visib === v ? "border-[#0f1240] bg-[#0f1240] text-white" : "border-[#dedbd3] bg-white text-[#14173d]"}`}>
                            {v === "cliente" ? "Visível ao cliente" : "Interno (só equipe)"}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
                {erro && <p className="text-[13px] text-rose-700">{erro}</p>}
                <button
                  type="button"
                  disabled={enviando}
                  onClick={() => void enviar()}
                  className="flex w-full items-center justify-center gap-2 rounded-[10px] bg-[#0f1240] px-4 py-3 text-[14px] font-semibold text-white hover:bg-[#3a40c9] disabled:opacity-50"
                >
                  {enviando ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                  {enviando ? "Enviando…" : "Enviar"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
