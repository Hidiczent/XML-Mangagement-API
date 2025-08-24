/*
  Warnings:

  - A unique constraint covering the columns `[xmlFileId,versionNo]` on the table `XmlVersion` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "public"."XmlFormatId" AS ENUM ('AUTO', 'A', 'B', 'ORDER', 'USERS_ROOT', 'GENERIC');

-- AlterTable
ALTER TABLE "public"."XmlFile" ADD COLUMN     "checksum" TEXT,
ADD COLUMN     "config" JSONB,
ADD COLUMN     "formatId" "public"."XmlFormatId" NOT NULL DEFAULT 'AUTO',
ADD COLUMN     "mime" TEXT,
ADD COLUMN     "size" INTEGER;

-- AlterTable
ALTER TABLE "public"."XmlVersion" ADD COLUMN     "stats" JSONB;

-- CreateIndex
CREATE INDEX "XmlFile_checksum_idx" ON "public"."XmlFile"("checksum");

-- CreateIndex
CREATE INDEX "XmlFile_createdAt_idx" ON "public"."XmlFile"("createdAt");

-- CreateIndex
CREATE INDEX "XmlVersion_createdAt_idx" ON "public"."XmlVersion"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "XmlVersion_xmlFileId_versionNo_key" ON "public"."XmlVersion"("xmlFileId", "versionNo");
