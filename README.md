# FSW Barber

Plataforma de descoberta e agendamento de serviços de barbearia, em evolução para um SaaS multiempresa.

> **Status: em desenvolvimento.** [Site publicado](https://fsw-barber-iota.vercel.app) para validação. Ainda não está aberto ao público nem cobrando clientes reais: pagamentos precisam de validação em sandbox e o envio de e-mail transacional não está ligado.

## Visão do produto

- **Clientes:** veem todas as barbearias num raio de 10 km. As cadastradas mostram detalhes, avaliações e planos; as demais aparecem com aviso de que não têm cadastro. Só quem assina um plano da barbearia consegue ver os barbeiros e horários livres e agendar.
- **Barbearias:** painel com agenda, planos de assinatura, assinantes, equipe com papéis, financeiro (só dono e gerente) e recebimento pelo Mercado Pago direto na conta da barbearia.
- **Barbeiros:** acesso próprio para controlar a jornada, as folgas e os próprios atendimentos.
- **Plataforma:** cobra a mensalidade das barbearias (cartão recorrente ou Pix) e suspende automaticamente quem não paga.

A mensalidade SaaS da barbearia é diferente do plano que a barbearia vende aos clientes. Os fluxos financeiros são separados.

## Stack

- Next.js 16 e React 19
- TypeScript
- Tailwind CSS 4
- Prisma ORM 5
- PostgreSQL (Neon)
- Asaas (padrão) ou Mercado Pago, atrás de uma interface que permite trocar de provedor
- Vercel para hospedagem e rotina diária (Cron)

## Desenvolvimento

Requisitos: Node.js 22 ou superior e acesso a um PostgreSQL compatível.

1. Instale as dependências com `npm ci`.
2. Copie `.env.example` para `.env` e preencha as variáveis.
3. Gere o Prisma Client com `npx prisma generate`.
4. Inicie o ambiente com `npm run dev`.

Não execute `prisma/seed.ts` contra o banco de produção. O seed contém dados demonstrativos.

## Documentação

- [Arquitetura SaaS, multi-tenancy e limites financeiros](docs/SAAS-ARCHITECTURE.md)
- [ADR 0001 — Identidade, membros e isolamento por barbearia](docs/adr/0001-identity-membership-and-tenant-isolation.md)
- [Configuração e publicação](docs/DEPLOYMENT.md)

## Estado atual

Implementado e testado ponta a ponta localmente: busca por proximidade, contas e papéis, agenda por barbeiro, planos e assinantes, regra "só assinante agenda", serviços avulsos, avaliações, financeiro, mensalidade da plataforma com suspensão automática e painel `/admin`.

Contas também têm troca de senha, redefinição por link (gerado em `/admin`) e limite de tentativas de login.

As integrações de pagamento (Asaas, padrão, e Mercado Pago) estão implementadas, mas precisam ser validadas em sandbox antes de cobrar clientes reais.

### Pendências antes de abrir ao público

- [ ] Validar o Asaas no sandbox real: conectar a barbearia, assinar um plano, pagar e conferir o webhook.
- [ ] Envio de e-mail (hoje a redefinição de senha passa pelo suporte).

## Qualidade

A integração contínua executa instalação, geração do Prisma Client, lint, build, verificação de tipos, migrations e testes. `npm run test:billing` cobre a lógica de cobrança e `npm run test:unit` cobre regras de agenda, importação e formatação. `npm run test:security` roda contra um servidor local.

## Privacidade e consentimento

Páginas públicas de [termos](https://fsw-barber-iota.vercel.app/termos), [privacidade](https://fsw-barber-iota.vercel.app/privacidade), [cookies](https://fsw-barber-iota.vercel.app/cookies) e [reembolso](https://fsw-barber-iota.vercel.app/reembolso). O banner de cookies oferece aceitar, recusar e personalizar (a medição de visitas só carrega com aceite). Cadastro e cobranças recorrentes exigem aceite dos termos, registrado com data e versão no banco.
