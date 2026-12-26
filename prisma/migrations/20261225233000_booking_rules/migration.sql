ALTER TABLE "Barbershop" ADD COLUMN "minNoticeMinutes" INTEGER NOT NULL DEFAULT 60,
ADD COLUMN "noShowLimit" INTEGER NOT NULL DEFAULT 2,
ADD COLUMN "requestExpiryHours" INTEGER NOT NULL DEFAULT 24;

ALTER TABLE "Booking" ADD COLUMN "offeredAt" TIMESTAMP(3);

CREATE TABLE "NoShowReset" (
    "id" TEXT NOT NULL,
    "barbershopId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NoShowReset_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "NoShowReset" ADD CONSTRAINT "NoShowReset_barbershopId_fkey" FOREIGN KEY ("barbershopId") REFERENCES "Barbershop"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "NoShowReset" ADD CONSTRAINT "NoShowReset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "WaitlistEntry" (
    "id" TEXT NOT NULL,
    "barbershopId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WaitlistEntry_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "WaitlistEntry" ADD CONSTRAINT "WaitlistEntry_barbershopId_fkey" FOREIGN KEY ("barbershopId") REFERENCES "Barbershop"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WaitlistEntry" ADD CONSTRAINT "WaitlistEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "NoShowReset_barbershopId_userId_idx" ON "NoShowReset"("barbershopId", "userId");
CREATE UNIQUE INDEX "WaitlistEntry_barbershopId_userId_day_key" ON "WaitlistEntry"("barbershopId", "userId", "day");
