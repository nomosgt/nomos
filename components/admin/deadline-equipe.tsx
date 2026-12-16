"use client";

/**
 * Deadlines por colaborador — criar e acompanhar prazos da equipe num
 * lugar só: agrupado por pessoa, com "+ Prazo", Concluir e Adiar inline.
 * Usa as APIs reais de atividades (as mesmas da bateria E2E).
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Check, CalendarClock, Loader2 } from "lucide-react";
import { Cd, StTag, fmtData } from "@/components/shell/proto-ui";

type Atv = {
  id: string; titulo: string; status: string; prazo: string | null;
  parceiro_id?: string | null; client_id?: string | null;
  parceiro_nome: string; cliente: string | null;
};
type Colab = { id: string; nome: string };
type ClienteOpt = { user_id: string; nome: string; empresa: string | null };

const inp = "w-full rounded-[9px] border border-[#dedbd3] bg-white px-3.5 py-2.5 text-[13.5px] text-[#14173d] outline-none focus:border-[#0f1240]";

function urg(prazo: string | null, status: string): "atraso" | "aviso" | "ok" | "sem" {
  if (status === "concluida" || status === "cancelada") return "ok";
  if (!prazo) return "sem";
  const dif = new Date(prazo).getTime() - Date.now();
  if (dif < 0) return "atraso";
  if (dif < 48 * 3600 * 1000) return "aviso";
  return "ok";
}

export function DeadlineEquipe() {
  const [atvs, setAtvs] = useState<Atv[] | null>(null);
  const [colabs, setColabs] = useState<Colab[]>([]);
  const [clientes, setClientes] = useState<ClienteOpt[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [novoPara, setNovoPara] = useState<string | null>(null); // colab (nome) do form aberto
  const [novoCliPara, setNovoCliPara] = useState<string | null>(null); // client_id do form aberto
  const [fColab, setFColab] = useState(""); // colaborador no form por cliente
  const [fTitulo, setFTitulo] = useState("");
  const [fPrazo, setFPrazo] = useState("");
  const [fCliente, setFCliente] = useState("");
  const [agindo, setAgindo] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setErro(null);
    try {
      const [a, o] = await Promise.all([
        fetch("/api/admin/atividades", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/admin/opcoes", { cache: "no-store" }).then((r) => r.json()),
      ]);
      const lista: Atv[] = (a.atividades || []).map((r: Record<string, unknown>) => ({
        id: r.id as string,
        titulo: r.titulo as string,
        status: r.status as string,
        prazo: (r.prazo as string) || null,
        parceiro_id: (r.parceiro_id as string) || null,
        client_id: (r.client_id as string) || null,
        parceiro_nome:
          ((r.responsavel_nome as string) ||
          ((r.parceiros_codigos as { nome?: string } | null)?.nome as string) ||
          "Equipe Arché").trim(),
        cliente:
          ((r.client_profiles as { empresa?: string; nome?: string } | null)?.empresa as string) ||
          ((r.client_profiles as { nome?: string } | null)?.nome as string) ||
          (r.cliente_empresa as string) || (r.cliente_nome as string) || null,
      }));
      setAtvs(lista);
      setColabs(o.colaboradores || []);
      setClientes(o.clientes || []);
    } catch { setErro("Erro de conexão."); setAtvs([]); }
  }, []);

  useEffect(() => { void carregar(); }, [carregar]);

  const grupos = useMemo(() => {
    const abertas = (atvs || []).filter((a) => a.status !== "concluida" && a.status !== "cancelada");
    const m = new Map<string, { nome: string; itens: Atv[] }>();
    for (const c of colabs) { const n = c.nome.trim(); m.set(n, { nome: n, itens: [] }); }
    for (const a of abertas) {
      if (!m.has(a.parceiro_nome)) m.set(a.parceiro_nome, { nome: a.parceiro_nome, itens: [] });
      m.get(a.parceiro_nome)!.itens.push(a);
    }
    for (const g of m.values()) g.itens.sort((x, y) => (x.prazo || "9999").localeCompare(y.prazo || "9999"));
    return [...m.values()].sort((x, y) => y.itens.length - x.itens.length);
  }, [atvs, colabs]);

  // visão por CLIENTE — só clientes com prazos abertos (sem bagunça)
  const gruposCli = useMemo(() => {
    const abertas = (atvs || []).filter((a) => a.status !== "concluida" && a.status !== "cancelada" && a.client_id);
    const m = new Map<string, { id: string; nome: string; itens: Atv[] }>();
    for (const a of abertas) {
      const id = a.client_id as string;
      if (!m.has(id)) m.set(id, { id, nome: a.cliente || "Cliente", itens: [] });
      m.get(id)!.itens.push(a);
    }
    for (const g of m.values()) g.itens.sort((x, y) => (x.prazo || "9999").localeCompare(y.prazo || "9999"));
    return [...m.values()].sort((x, y) => y.itens.length - x.itens.length);
  }, [atvs]);

  async function criarParaCliente(clientId: string) {
    const colab = colabs.find((c) => c.id === fColab);
    if (!colab || fTitulo.trim().length < 3) return;
    setAgindo("novo");
    try {
      const r = await fetch("/api/admin/atividades", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titulo: fTitulo.trim(), parceiro_id: colab.id,
          client_id: clientId,
          prioridade: "media",
          prazo: fPrazo ? new Date(fPrazo).toISOString() : null,
          visivel_cliente: false,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { alert(j.error || "Falha ao criar."); return; }
      setFTitulo(""); setFPrazo(""); setFColab(""); setNovoCliPara(null);
      await carregar();
    } finally { setAgindo(null); }
  }

  async function criar(colabNome: string) {
    const colab = colabs.find((c) => c.nome.trim() === colabNome);
    if (!colab || fTitulo.trim().length < 3) return;
    setAgindo("novo");
    try {
      const r = await fetch("/api/admin/atividades", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titulo: fTitulo.trim(), parceiro_id: colab.id,
          client_id: fCliente || null,
          prioridade: "media",
          prazo: fPrazo ? new Date(fPrazo).toISOString() : null,
          visivel_cliente: false,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { alert(j.error || "Falha ao criar."); return; }
      setFTitulo(""); setFPrazo(""); setFCliente(""); setNovoPara(null);
      await carregar();
    } finally { setAgindo(null); }
  }

  async function patch(id: string, body: Record<string, unknown>) {
    setAgindo(id);
    try {
      const r = await fetch("/api/admin/atividades", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...body }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { alert(j.error || "Falha."); return; }
      await carregar();
    } finally { setAgindo(null); }
  }

  function adiar(a: Atv) {
    const atual = a.prazo ? a.prazo.slice(0, 10) : "";
    const v = prompt(`Novo prazo para "${a.titulo}" (AAAA-MM-DD):`, atual);
    if (!v) return;
    const d = new Date(v + "T18:00:00");
    if (isNaN(d.getTime())) { alert("Data inválida."); return; }
    void patch(a.id, { prazo: d.toISOString() });
  }

  if (atvs === null) return <p className="text-[13px] text-[#8a8ca3]">Carregando…</p>;
  if (erro) {
    return (
      <div className="rounded-[10px] border border-rose-200 bg-rose-50 p-5 text-[13.5px] text-rose-800">
        {erro} <button className="ml-2 underline" onClick={() => void carregar()}>Tentar novamente</button>
      </div>
    );
  }

  const totalAbertas = grupos.reduce((n, g) => n + g.itens.length, 0);
  const totalAtraso = grupos.reduce((n, g) => n + g.itens.filter((a) => urg(a.prazo, a.status) === "atraso").length, 0);

  return (
    <>
    <Cd title="Deadlines por colaborador" mono={`${totalAbertas} abertas · ${totalAtraso} atrasada(s)`}>
      <div className="space-y-5">
        {grupos.map((g) => {
          const atrasos = g.itens.filter((a) => urg(a.prazo, a.status) === "atraso").length;
          return (
            <div key={g.nome} className="rounded-[10px] border border-[#efece6]">
              {/* cabeçalho do colaborador */}
              <div className="flex flex-wrap items-center gap-3 border-b border-[#f1eee8] px-4 py-3">
                <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-[#3a40c9] text-[11px] font-semibold text-white">
                  {g.nome.split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("")}
                </span>
                <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-[#0f1240]">{g.nome}</span>
                {atrasos > 0 && <StTag tone="bad">{atrasos} atrasada(s)</StTag>}
                <StTag tone={g.itens.length ? "info" : "ok"}>{g.itens.length ? `${g.itens.length} aberta(s)` : "sem prazos ativos"}</StTag>
                <button
                  type="button"
                  className="inline-flex h-[30px] items-center gap-1.5 rounded-[8px] bg-[#0f1240] px-3 text-[12px] font-semibold text-white hover:bg-[#3a40c9]"
                  onClick={() => { setNovoPara(novoPara === g.nome ? null : g.nome); setNovoCliPara(null); setFTitulo(""); setFPrazo(""); setFCliente(""); }}
                >
                  <Plus size={13} /> Prazo
                </button>
              </div>

              {/* form inline de novo prazo */}
              {novoPara === g.nome && (
                <div className="grid grid-cols-1 gap-2 border-b border-[#f1eee8] bg-[#faf9f6] px-4 py-3 md:grid-cols-[1.6fr_1fr_1fr_auto]">
                  <input className={inp} placeholder="O que precisa ser feito? *" value={fTitulo} onChange={(e) => setFTitulo(e.target.value)} />
                  <input className={inp} type="datetime-local" value={fPrazo} onChange={(e) => setFPrazo(e.target.value)} />
                  <select className={inp} value={fCliente} onChange={(e) => setFCliente(e.target.value)}>
                    <option value="">Cliente (opcional)</option>
                    {clientes.map((c) => <option key={c.user_id} value={c.user_id}>{c.empresa || c.nome}</option>)}
                  </select>
                  <button
                    type="button"
                    disabled={agindo === "novo" || fTitulo.trim().length < 3}
                    onClick={() => void criar(g.nome)}
                    className="inline-flex h-[42px] items-center justify-center gap-1.5 rounded-[9px] bg-[#1d8a5a] px-4 text-[13px] font-semibold text-white hover:bg-[#177449] disabled:opacity-50"
                  >
                    {agindo === "novo" ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Criar
                  </button>
                </div>
              )}

              {/* prazos abertos */}
              {g.itens.length > 0 && (
                <div className="divide-y divide-[#f7f4ee]">
                  {g.itens.map((a) => {
                    const u = urg(a.prazo, a.status);
                    return (
                      <div key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                        <span className={`h-2.5 w-2.5 flex-none rounded-full ${u === "atraso" ? "bg-rose-500" : u === "aviso" ? "bg-amber-400" : u === "sem" ? "bg-[#d8d4ca]" : "bg-emerald-400"}`} />
                        <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-[#14173d]">{a.titulo}</span>
                        {a.cliente && <span className="font-mono text-[11px] text-[#8a8ca3]">{a.cliente}</span>}
                        <span className={`whitespace-nowrap font-mono text-[12px] ${u === "atraso" ? "font-semibold text-rose-700" : "text-[#6b6e88]"}`}>
                          {a.prazo ? fmtData(a.prazo, true) : "sem prazo"}
                        </span>
                        <StTag tone={a.status === "aguardando_revisao" ? "warn" : "info"}>{a.status.replace(/_/g, " ")}</StTag>
                        <button type="button" title="Adiar prazo" disabled={agindo === a.id} onClick={() => adiar(a)}
                          className="inline-flex h-[28px] items-center gap-1 rounded-[7px] border border-[#dedbd3] bg-white px-2.5 text-[11.5px] font-semibold text-[#14173d] hover:border-[#0f1240] disabled:opacity-50">
                          <CalendarClock size={12} /> Adiar
                        </button>
                        <button type="button" title="Marcar concluída" disabled={agindo === a.id} onClick={() => void patch(a.id, { status: "concluida" })}
                          className="inline-flex h-[28px] items-center gap-1 rounded-[7px] bg-[#1d8a5a] px-2.5 text-[11.5px] font-semibold text-white hover:bg-[#177449] disabled:opacity-50">
                          <Check size={12} /> Concluir
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
        {grupos.length === 0 && <p className="text-[13px] text-[#8a8ca3]">Nenhum colaborador ativo.</p>}
      </div>
    </Cd>

    {/* mesma informação, lente invertida: o que cada CLIENTE tem em aberto */}
    <div className="mt-6">
      <Cd title="Deadlines por cliente" mono={`${gruposCli.length} cliente(s) com prazos`}>
        {gruposCli.length === 0 ? (
          <p className="text-[13px] text-[#8a8ca3]">Nenhum cliente com prazo em aberto.</p>
        ) : (
          <div className="space-y-5">
            {gruposCli.map((g) => {
              const atrasos = g.itens.filter((a) => urg(a.prazo, a.status) === "atraso").length;
              return (
                <div key={g.id} className="rounded-[10px] border border-[#efece6]">
                  <div className="flex flex-wrap items-center gap-3 border-b border-[#f1eee8] px-4 py-3">
                    <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-[#0f1240] text-[11px] font-semibold text-white">
                      {g.nome.split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("")}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-[#0f1240]">{g.nome}</span>
                    {atrasos > 0 && <StTag tone="bad">{atrasos} atrasada(s)</StTag>}
                    <StTag tone="info">{g.itens.length} aberta(s)</StTag>
                    <button
                      type="button"
                      className="inline-flex h-[30px] items-center gap-1.5 rounded-[8px] bg-[#0f1240] px-3 text-[12px] font-semibold text-white hover:bg-[#3a40c9]"
                      onClick={() => { setNovoCliPara(novoCliPara === g.id ? null : g.id); setNovoPara(null); setFTitulo(""); setFPrazo(""); setFColab(""); }}
                    >
                      <Plus size={13} /> Prazo
                    </button>
                  </div>

                  {novoCliPara === g.id && (
                    <div className="grid grid-cols-1 gap-2 border-b border-[#f1eee8] bg-[#faf9f6] px-4 py-3 md:grid-cols-[1.6fr_1fr_1fr_auto]">
                      <input className={inp} placeholder="O que precisa ser feito? *" value={fTitulo} onChange={(e) => setFTitulo(e.target.value)} />
                      <input className={inp} type="datetime-local" value={fPrazo} onChange={(e) => setFPrazo(e.target.value)} />
                      <select className={inp} value={fColab} onChange={(e) => setFColab(e.target.value)}>
                        <option value="">Colaborador responsável *</option>
                        {colabs.map((c) => <option key={c.id} value={c.id}>{c.nome.trim()}</option>)}
                      </select>
                      <button
                        type="button"
                        disabled={agindo === "novo" || fTitulo.trim().length < 3 || !fColab}
                        onClick={() => void criarParaCliente(g.id)}
                        className="inline-flex h-[42px] items-center justify-center gap-1.5 rounded-[9px] bg-[#1d8a5a] px-4 text-[13px] font-semibold text-white hover:bg-[#177449] disabled:opacity-50"
                      >
                        {agindo === "novo" ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Criar
                      </button>
                    </div>
                  )}

                  <div className="divide-y divide-[#f7f4ee]">
                    {g.itens.map((a) => {
                      const u = urg(a.prazo, a.status);
                      return (
                        <div key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                          <span className={`h-2.5 w-2.5 flex-none rounded-full ${u === "atraso" ? "bg-rose-500" : u === "aviso" ? "bg-amber-400" : u === "sem" ? "bg-[#d8d4ca]" : "bg-emerald-400"}`} />
                          <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-[#14173d]">{a.titulo}</span>
                          <span className="font-mono text-[11px] text-[#8a8ca3]">{a.parceiro_nome}</span>
                          <span className={`whitespace-nowrap font-mono text-[12px] ${u === "atraso" ? "font-semibold text-rose-700" : "text-[#6b6e88]"}`}>
                            {a.prazo ? fmtData(a.prazo, true) : "sem prazo"}
                          </span>
                          <StTag tone={a.status === "aguardando_revisao" ? "warn" : "info"}>{a.status.replace(/_/g, " ")}</StTag>
                          <button type="button" title="Adiar prazo" disabled={agindo === a.id} onClick={() => adiar(a)}
                            className="inline-flex h-[28px] items-center gap-1 rounded-[7px] border border-[#dedbd3] bg-white px-2.5 text-[11.5px] font-semibold text-[#14173d] hover:border-[#0f1240] disabled:opacity-50">
                            <CalendarClock size={12} /> Adiar
                          </button>
                          <button type="button" title="Marcar concluída" disabled={agindo === a.id} onClick={() => void patch(a.id, { status: "concluida" })}
                            className="inline-flex h-[28px] items-center gap-1 rounded-[7px] bg-[#1d8a5a] px-2.5 text-[11.5px] font-semibold text-white hover:bg-[#177449] disabled:opacity-50">
                            <Check size={12} /> Concluir
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Cd>
    </div>
    </>
  );
}
