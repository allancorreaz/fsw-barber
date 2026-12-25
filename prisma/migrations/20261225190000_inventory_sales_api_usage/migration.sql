-- Somente cria tipos e tabelas novas; não altera dados existentes.
CREATE TYPE "ProductKind" AS ENUM ('SALE', 'SUPPLY');
CREATE TYPE "StockMovementType" AS ENUM ('PURCHASE', 'SALE', 'CONSUMPTION', 'ADJUSTMENT');

CREATE TABLE "Product" (
  "id" TEXT NOT NULL,
  "barbershopId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "kind" "ProductKind" NOT NULL,
  "unit" TEXT NOT NULL DEFAULT 'un',
  "price" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "cost" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "stock" DECIMAL(12,3) NOT NULL DEFAULT 0,
  "minStock" DECIMAL(12,3) NOT NULL DEFAULT 0,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Product_barbershopId_name_key" ON "Product"("barbershopId", "name");

CREATE TABLE "StockMovement" (
  "id" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "type" "StockMovementType" NOT NULL,
  "quantity" DECIMAL(12,3) NOT NULL,
  "note" TEXT,
  "saleId" TEXT,
  "bookingId" TEXT,
  "userId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "StockMovement_productId_createdAt_idx" ON "StockMovement"("productId", "createdAt");

CREATE TABLE "ServiceSupply" (
  "serviceId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "quantity" DECIMAL(12,3) NOT NULL,
  CONSTRAINT "ServiceSupply_pkey" PRIMARY KEY ("serviceId", "productId")
);

CREATE TABLE "Sale" (
  "id" TEXT NOT NULL,
  "barbershopId" TEXT NOT NULL,
  "sellerId" TEXT NOT NULL,
  "method" TEXT NOT NULL,
  "total" DECIMAL(10,2) NOT NULL,
  "cancelledAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Sale_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Sale_barbershopId_createdAt_idx" ON "Sale"("barbershopId", "createdAt");

CREATE TABLE "SaleItem" (
  "id" TEXT NOT NULL,
  "saleId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "unitPrice" DECIMAL(10,2) NOT NULL,
  "unitCost" DECIMAL(10,2) NOT NULL,
  CONSTRAINT "SaleItem_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SaleItem_saleId_idx" ON "SaleItem"("saleId");

CREATE TABLE "ApiUsage" (
  "key" TEXT NOT NULL,
  "count" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "ApiUsage_pkey" PRIMARY KEY ("key")
);

ALTER TABLE "Product" ADD CONSTRAINT "Product_barbershopId_fkey" FOREIGN KEY ("barbershopId") REFERENCES "Barbershop"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ServiceSupply" ADD CONSTRAINT "ServiceSupply_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "BarbershopService"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ServiceSupply" ADD CONSTRAINT "ServiceSupply_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_barbershopId_fkey" FOREIGN KEY ("barbershopId") REFERENCES "Barbershop"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SaleItem" ADD CONSTRAINT "SaleItem_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SaleItem" ADD CONSTRAINT "SaleItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
