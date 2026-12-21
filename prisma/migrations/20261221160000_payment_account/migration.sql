-- Conta de gateway conectada por chave de API (Asaas)
CREATE TABLE "PaymentAccount" ("id" TEXT NOT NULL,"barbershopId" TEXT NOT NULL,"provider" TEXT NOT NULL,"apiKeyEnc" TEXT NOT NULL,"accountName" TEXT,"walletId" TEXT,"webhookId" TEXT,"webhookTokenHash" TEXT NOT NULL,"liveMode" BOOLEAN NOT NULL DEFAULT FALSE,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,CONSTRAINT "PaymentAccount_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "PaymentAccount_barbershopId_key" ON "PaymentAccount"("barbershopId");
CREATE UNIQUE INDEX "PaymentAccount_webhookTokenHash_key" ON "PaymentAccount"("webhookTokenHash");
ALTER TABLE "PaymentAccount" ADD CONSTRAINT "PaymentAccount_barbershopId_fkey" FOREIGN KEY ("barbershopId") REFERENCES "Barbershop"("id") ON DELETE CASCADE ON UPDATE CASCADE;
