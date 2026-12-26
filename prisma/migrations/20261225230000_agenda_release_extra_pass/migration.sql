CREATE TABLE "AgendaRelease" (
    "id" TEXT NOT NULL,
    "professionalId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AgendaRelease_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ExtraBookingPass" (
    "id" TEXT NOT NULL,
    "barbershopId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExtraBookingPass_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AgendaRelease_professionalId_day_startTime_key" ON "AgendaRelease"("professionalId", "day", "startTime");
CREATE INDEX "ExtraBookingPass_barbershopId_userId_usedAt_idx" ON "ExtraBookingPass"("barbershopId", "userId", "usedAt");

ALTER TABLE "AgendaRelease" ADD CONSTRAINT "AgendaRelease_professionalId_fkey" FOREIGN KEY ("professionalId") REFERENCES "Professional"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExtraBookingPass" ADD CONSTRAINT "ExtraBookingPass_barbershopId_fkey" FOREIGN KEY ("barbershopId") REFERENCES "Barbershop"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExtraBookingPass" ADD CONSTRAINT "ExtraBookingPass_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
