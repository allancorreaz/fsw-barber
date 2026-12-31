ALTER TABLE "SaasPlan" ADD COLUMN "maxProfessionals" INTEGER;

INSERT INTO "SaasPlan" ("id","name","description","price","cycle","active","maxProfessionals","features","updatedAt") VALUES
 (gen_random_uuid()::text,'Solo','Para quem atende sozinho',140,'MONTHLY',true,1,'{"all":true}',CURRENT_TIMESTAMP),
 (gen_random_uuid()::text,'Equipe','Para barbearias com mais de um profissional',199.90,'MONTHLY',false,NULL,'{"all":true}',CURRENT_TIMESTAMP)
ON CONFLICT ("name") DO NOTHING;

-- Quem ainda está no teste e não abriu cobrança passa para o plano Solo.
UPDATE "SaasSubscription" s SET "planId" = p."id", "amount" = p."price"
FROM "SaasPlan" p
WHERE p."name" = 'Solo' AND s."status" = 'PENDING' AND s."gatewaySubscriptionId" IS NULL;

-- O plano antigo de R$ 79,90 sai de venda.
UPDATE "SaasPlan" SET "active" = false WHERE "name" = 'Plano Barbearia';
