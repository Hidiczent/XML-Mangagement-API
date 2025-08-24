-- CreateTable
CREATE TABLE "public"."DocSchema" (
    "id" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "columns" JSONB NOT NULL,
    "listFields" JSONB,
    "filterKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocSchema_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."DocRow" (
    "id" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "rowNo" INTEGER NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocRow_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DocSchema_versionId_key" ON "public"."DocSchema"("versionId");

-- CreateIndex
CREATE INDEX "DocRow_versionId_rowNo_idx" ON "public"."DocRow"("versionId", "rowNo");

-- CreateIndex
CREATE INDEX "DocRow_versionId_idx" ON "public"."DocRow"("versionId");

-- CreateIndex
CREATE INDEX "DocRow_createdAt_idx" ON "public"."DocRow"("createdAt");

-- AddForeignKey
ALTER TABLE "public"."DocSchema" ADD CONSTRAINT "DocSchema_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "public"."XmlVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."DocRow" ADD CONSTRAINT "DocRow_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "public"."XmlVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
