-- Preços de mercado. Só altera o que ainda está com o valor inicial (não desfaz edição feita no /admin).
UPDATE "SaasPlan" SET "price" = 69.90 WHERE "name" = 'Solo' AND "price" = 140;
UPDATE "SaasPlan" SET "price" = 109.90, "maxProfessionals" = 5, "active" = true,
  "description" = 'Para barbearias com até 5 profissionais'
WHERE "name" = 'Equipe' AND "price" = 199.90;
INSERT INTO "SaasPlan" ("id","name","description","price","cycle","active","maxProfessionals","features","updatedAt") VALUES
 (gen_random_uuid()::text,'Ilimitado','Sem limite de profissionais',159.90,'MONTHLY',true,NULL,'{"all":true}',CURRENT_TIMESTAMP)
ON CONFLICT ("name") DO NOTHING;
UPDATE "SaasSubscription" s SET "amount" = p."price" FROM "SaasPlan" p
WHERE s."planId" = p."id" AND s."status" = 'PENDING' AND s."gatewaySubscriptionId" IS NULL;
