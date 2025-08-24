-- CreateTable
CREATE TABLE "public"."User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "role" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."XmlFile" (
    "id" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "serviceType" TEXT NOT NULL,
    "uploadedBy" TEXT,
    "uploadedIp" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "XmlFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."XmlVersion" (
    "id" TEXT NOT NULL,
    "xmlFileId" TEXT NOT NULL,
    "versionNo" INTEGER NOT NULL,
    "rawXml" TEXT NOT NULL,
    "jsonData" JSONB NOT NULL,
    "userCount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "XmlVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ServiceType" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ServiceType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."AuditLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "resource" TEXT,
    "meta" JSONB,
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "public"."User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "XmlFile_fileName_key" ON "public"."XmlFile"("fileName");

-- CreateIndex
CREATE INDEX "XmlVersion_xmlFileId_versionNo_idx" ON "public"."XmlVersion"("xmlFileId", "versionNo");

-- CreateIndex
CREATE UNIQUE INDEX "ServiceType_code_key" ON "public"."ServiceType"("code");

-- AddForeignKey
ALTER TABLE "public"."XmlVersion" ADD CONSTRAINT "XmlVersion_xmlFileId_fkey" FOREIGN KEY ("xmlFileId") REFERENCES "public"."XmlFile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
