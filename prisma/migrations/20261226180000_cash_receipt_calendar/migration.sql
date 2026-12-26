-- Apenas acréscimos: nada existente é alterado ou apagado.
ALTER TABLE "Barbershop" ADD COLUMN "receiptEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "receiptSenderName" TEXT, ADD COLUMN "receiptSenderEmail" TEXT,
  ADD COLUMN "receiptMessage" TEXT, ADD COLUMN "brevoKeyEnc" TEXT;
ALTER TABLE "User" ADD COLUMN "calendarToken" TEXT;
ALTER TABLE "Professional" ADD COLUMN "calendarToken" TEXT;
ALTER TABLE "Booking" ADD COLUMN "receiptSentAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "User_calendarToken_key" ON "User"("calendarToken");
CREATE UNIQUE INDEX "Professional_calendarToken_key" ON "Professional"("calendarToken");

CREATE TABLE "CashSession" (
  "id" TEXT NOT NULL, "barbershopId" TEXT NOT NULL, "openedById" TEXT NOT NULL,
  "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "openingAmount" DECIMAL(10,2) NOT NULL, "closedAt" TIMESTAMP(3), "closedById" TEXT,
  "expectedAmount" DECIMAL(10,2), "countedAmount" DECIMAL(10,2), "note" TEXT,
  CONSTRAINT "CashSession_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "CashEntry" (
  "id" TEXT NOT NULL, "sessionId" TEXT NOT NULL, "type" TEXT NOT NULL,
  "amount" DECIMAL(10,2) NOT NULL, "description" TEXT NOT NULL, "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CashEntry_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CashSession_barbershopId_openedAt_idx" ON "CashSession"("barbershopId", "openedAt");
CREATE INDEX "CashEntry_sessionId_idx" ON "CashEntry"("sessionId");
-- Só um caixa aberto por barbearia.
CREATE UNIQUE INDEX "CashSession_one_open" ON "CashSession"("barbershopId") WHERE "closedAt" IS NULL;
ALTER TABLE "CashSession" ADD CONSTRAINT "CashSession_barbershopId_fkey" FOREIGN KEY ("barbershopId") REFERENCES "Barbershop"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CashEntry" ADD CONSTRAINT "CashEntry_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "CashSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
