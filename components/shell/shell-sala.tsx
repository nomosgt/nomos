"use client";

/**
 * Shell da Sala do Cliente — menu ENXUTO: 5 itens do dia-a-dia
 * (Visão geral, Meus projetos, Mensagens, Documentos, Aprovações);
 * o resto sob "Mais". Nenhuma rota removida.
 */

import type { ReactNode } from "react";
import {
  LayoutDashboard, Newspaper, CircleCheckBig, FileText, MessageCircle, LifeBuoy,
  Clock3, CalendarClock, KeyRound, Briefcase, Route, TrendingUp, BarChart3, User,
} from "lucide-react";
import { ArcheShell, type ShellGroup } from "./arche-shell";

const GROUPS: ShellGroup[] = [
  {
    titulo: "Meu espaço",
    itens: [
      { key: "visao", label: "Visão geral", icon: LayoutDashboard, href: "/sala" },
      { key: "projetos", label: "Meus projetos", icon: Briefcase, href: "/sala/projetos" },
      { key: "mensagens", label: "Mensagens", icon: MessageCircle, href: "/sala/mensagens" },
      { key: "documentos", label: "Documentos", icon: FileText, href: "/sala/documentos" },
      { key: "aprovacoes", label: "Aprovações", icon: CircleCheckBig, href: "/sala/aprovacoes" },
    ],
  },
];

const EXTRAS: ShellGroup[] = [
  {
    titulo: "Acompanhamento",
    itens: [
      { key: "deadline", label: "Deadline", icon: Route, href: "/sala/deadline" },
      { key: "atualizacoes", label: "Atualizações", icon: Newspaper, href: "/sala/atualizacoes" },
      { key: "financeiro", label: "Financeiro", icon: TrendingUp, href: "/sala/financeiro" },
      { key: "horas", label: "Horas técnicas", icon: Clock3, href: "/sala/horas" },
      { key: "reunioes", label: "Reuniões", icon: CalendarClock, href: "/sala/reunioes" },
      { key: "relatorios", label: "Relatórios", icon: BarChart3, href: "/sala/relatorios" },
    ],
  },
  {
    titulo: "Conta",
    itens: [
      { key: "seguranca", label: "Segurança financeira", icon: KeyRound, href: "/sala/seguranca" },
      { key: "conta", label: "Minha conta", icon: User, href: "/sala/conta" },
      { key: "suporte", label: "Suporte", icon: LifeBuoy, href: "/sala/suporte" },
    ],
  },
];

export function ShellSala({
  nome,
  empresa,
  children,
}: {
  nome: string;
  empresa?: string | null;
  children: ReactNode;
}) {
  return (
    <ArcheShell
      area="Sala do cliente"
      groups={GROUPS}
      extras={EXTRAS}
      userName={nome}
      userSub={empresa || undefined}
      logoutPath="/sala/sair"
    >
      {children}
    </ArcheShell>
  );
}
