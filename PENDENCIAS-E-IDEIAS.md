# ARCHÉ · Pendências e Ideias (atualizado 26/12/2026 — commit base 573bcb2)

## PENDÊNCIAS OPERACIONAIS (do Éverton/Tuffi, não de código)
1. **Mariana Colombini (Mercado Lago)**: Sala vazia — subir as causas/análises dela
   e designar uma colaboradora (cartão da Central de Comando → Clientes atribuídos).
   Login já criado e testado.
2. **Caroline**: percentual/comissão está 0 — ajustar conforme contrato em /admin/colaboradores.
3. **Lúmia**: confirmar se raquel@lumia.com.br é o e-mail REAL da Raquel (era placeholder;
   login funciona, mas recuperação de senha não, se o e-mail for falso).
4. **Lúmia**: responder a mensagem da Raquel parada desde 06/12 (certidões de não leitura
   no TJSP, nº do processo da equiparação, senhas dos autos).
5. **Lúmia**: 2 casos com título quase igual ("Ação judicial" / "Ação Judicial") —
   decidir se é duplicata e arquivar um.
6. **Tomelin**: gerar token antifraude (/admin → Mais → Segurança) — bom momento: ao vivo
   numa reunião com a cliente.
7. **Supabase**: nada pendente — v1→v28 aplicadas e auditadas em 26/12 (22/22 tabelas,
   buckets OK, dados reais íntegros). O arquivo lib/db/CONSOLIDADO-v1-a-v28.sql existe
   como seguro de recuperação; só rodar no projeto certo (ref egihkddpvjoskhoaswus).

## PENDÊNCIAS DE CÓDIGO (próximos incrementos)
8. **"Adiar" do deadline**: hoje pede a data digitada (AAAA-MM-DD) — trocar por
   calendário clicável (mini datepicker inline).
9. **Status "suspenso" com efeito**: hoje é informativo; decidir se suspenso/em_analise
   bloqueiam o login do cliente na Sala (implementação curta no middleware).
10. **Auto-vínculo**: quando uma indicação de colaborador converte em cliente,
    criar parceiro_clientes automaticamente (hoje a designação é manual).
11. **Barra de progresso** no upload das Ações Rápidas (arquivos grandes parecem travados).
12. **E2E storage**: bateria cobre upload binário real (smoke-handoff 32/32); falta
    versão em produção com sessão visual de admin (PLANO-E2E #34/#35, homologação formal).

## IDEIAS / BRAINSTORMS APROVADOS EM CONCEITO
### ⭐ Operador IA no painel do adm (a "parada da IA foda")
Evolução do Copiloto: caixa de comando em português que EXECUTA, usando as mesmas
APIs testadas na bateria (zero caminho novo pro banco):
- criar demanda com prazo p/ colaboradora · adiar/concluir prazos
- marcar documento do checklist como "em mãos"
- enviar mensagem a cliente · publicar atualização na Sala
- consultas: "o que a Gabriela tem essa semana?", "resume as mensagens não lidas"
Travas definidas: confirmação de 1 clique antes de executar (decisão pendente:
confirmar tudo, ou só ações visíveis ao cliente); nunca toca financeiro, exclusões,
senhas e tokens; toda ação registrada na auditoria como "Operador IA (autorizado por …)".
Roda na chave Anthropic já configurada (centavos por comando). Status: aguardando o
"vai" do Éverton/Tuffi. Mudanças de CÓDIGO seguem fora dele (revisão + testes antes do ar).

### Outras ideias registradas
- Cartão "Deadlines por colaborador" replicado no perfil individual do colaborador.
- Resumo IA semanal automático por cliente (rascunho de atualização da Sala para o adm aprovar).
- Notificação WhatsApp/email para o cliente quando sai atualização na Sala (hoje só in-app).
- Exportar Deadline/Relatórios em PDF com um clique direto da tela.

## COMO RETOMAR O TRABALHO (qualquer chat/máquina)
- Código: github.com/nomosgt/nomos (main). Local: C:\nomosgt\nomos gt.
- Handoff completo: HANDOFF-ARCHE.md na raiz do repo.
- Regras: taxonomia honesta (IMPLEMENTADO ≠ PUBLICADO ≠ MIGRATION ≠ HOMOLOGADO),
  testes locais com fixtures [TESTE*] + limpeza total, commit kebab-case, push = deploy.
