# HANDOFF — Plataforma ARCHÉ (26/12/2026)

Cole este arquivo inteiro no novo chat. Ele resume onde está tudo e como trabalhar.

## O que é
Plataforma da Arché Inteligência Empresarial (recuperação tributária). Três áreas:
**Admin** (/admin — Éverton/Tuffi), **Central do Parceiro** (/parceiros — colaboradoras,
login por código ARC-XXXXXX), **Sala do cliente** (/sala — login email+senha).
Site: **https://www.archebrasil.com.br** · Login: /acesso

## Onde está o código (fonte da verdade)
- GitHub: **github.com/nomosgt/nomos**, branch **main**, último commit **573bcb2**
- Cópia local (PC do Tuffi): `C:\nomosgt\nomos gt` — idêntica ao GitHub, árvore limpa
- Deploy: Vercel, automático a cada push na main (propaga em ~45s)
- Stack: Next.js 15 App Router · Tailwind v4 · Supabase (Postgres + Auth + Storage) · zod

## Banco (Supabase, ref egihkddpvjoskhoaswus)
- Migrations TODAS aplicadas até **v28** (confirmado em 26/12 com prova real no banco):
  v26 reuniões/indicações/horas/token antifraude · v27 etapas+checklist documental ·
  v28 status de cliente (em_analise/ativo/pausado/suspenso/finalizado/inadimplente)
- SQLs versionados em `lib/db/*.sql`
- RLS ligado sem policies de escrita → escrita SÓ via service role no servidor
  (`lib/supabase/admin.ts`). Segredos em `.env.local` (NUNCA colar chaves em chat).

## Mapa das features recentes (tudo testado e no ar)
- Deadline do adm: `app/admin/deadline/page.tsx` + `components/admin/deadline-equipe.tsx`
  (blocos POR COLABORADOR e POR CLIENTE, + Prazo/Adiar/Concluir inline) +
  `deadline-projetos.tsx` (etapas 1-7, pendências documentais, visível ao cliente)
- Checklist de documentação: ADM controla em /admin/deadline (API `/api/admin/deadline`);
  colaborador SÓ VISUALIZA (`/api/parceiros/checklist` — PATCH devolve 405 de propósito)
- Demandas: `components/admin/atividades-admin.tsx` (abas Abertas × Concluídas, verdes)
- Arquivos mão dupla: `components/admin/arquivos-colaboradores.tsx` (recebe + botão
  Enviar arquivo por pasta) · API `/api/admin/arquivos-colaborador` (bucket `parceiros/<id>/`,
  isolamento por pasta) · Ações Rápidas (`acoes-rapidas.tsx`) com destino caso OU colaborador
- Exclusão de cliente: botão na ficha (`excluir-cliente.tsx`), DELETE em
  `/api/admin/clientes` — cascade total + limpa storage + libera e-mail
- Status editável na lista de clientes: `status-cliente.tsx` + PATCH `/api/admin/clientes`
- Atribuição cliente↔colaborador: cartão da Central de Comando (/admin/colaboradores,
  `clientes-atribuidos.tsx`) — define o que o colaborador vê
- Painel colaborador: prazos primeiro + 3 botões (Subir arquivo/Progresso/Demandas)
- Sala do cliente: botões "Tirar uma dúvida" e "Ver meus processos" no topo

## Contas reais (senhas já entregues ao Tuffi por WhatsApp — não repetir em chat)
- Tomelin: login graziani@frigorificotomelin.com.br · 4 causas (R$ 6,2 mi) + checklist 10 docs · Gabriela designada
- Lúmia: raquel@lumia.com.br · Gabriela designada
- Mariana Colombini (Mercado Lago): supermercadodolago@gmail.com · SEM causas e SEM colaboradora ainda
- Colaboradoras (código ARC): Caroline, Gabriela Prado Ramos, Júlia Alves

## Como trabalhar (regras do projeto)
- Taxonomia honesta: IMPLEMENTADO ≠ PUBLICADO ≠ MIGRATION APLICADA ≠ HOMOLOGADO.
  Nunca declarar PASS sem execução real.
- Testes: `scripts/e2e-local.mjs` (46 testes, 3 personas fictícias [TESTE]) +
  `scripts/smoke-handoff.mjs` (32, inclui uploads binários reais) + limpeza
  `e2e-cleanup.mjs` — rodar contra `npx next dev -p 3000`, produção intocada,
  SEMPRE apagar fixtures no fim (varrer também atividades/analises órfãs por prefixo).
- Commits: mensagem única kebab-case, sem espaços. Push na main = deploy.
- `next build` local falha em lints react-hooks pré-existentes — Vercel builda normal;
  validar com `npx tsc --noEmit`.
- Não usar dados/credenciais de clientes reais em teste; não criar usuário de produção
  sem autorização do operador.

## Pendências abertas
1. Mariana Colombini: subir causas + designar colaboradora (Sala dela está vazia)
2. Percentual/comissão da Caroline = 0 (ajustar conforme contrato)
3. Confirmar se raquel@lumia.com.br é o e-mail real da Raquel (era placeholder)
4. Token antifraude: Tomelin ainda sem token (gerar em /admin → Mais → Segurança)
5. Responder mensagem da Raquel (Lúmia) parada desde 06/12
6. Lúmia tem 2 casos com títulos quase iguais ("Ação judicial") — Éverton decide se é duplicata
7. Operador IA no adm (proposta aprovável: executa ações via APIs testadas, com
   confirmação de 1 clique; decisão pendente: confirmar tudo ou só ações visíveis ao cliente)
8. "Adiar" do deadline usa data digitada — trocar por calendário clicável (melhoria)

## Limitação do chat no celular
Um chat novo no celular NÃO enxerga o PC do Tuffi. Ele lê o código se tiver o conector
do GitHub conectado (repo nomosgt/nomos). Sem isso, funciona como consultor usando este
handoff — e as mudanças de código ficam pra quando voltar ao desktop.
