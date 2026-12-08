BEGIN;

-- AlterTable
ALTER TABLE "Horse" ADD COLUMN     "zoneId" TEXT;

-- AlterTable
ALTER TABLE "CareCompletion" ADD COLUMN     "completionRequestId" TEXT;

-- AlterTable
ALTER TABLE "FarmTask" ADD COLUMN     "zoneId" TEXT;

-- CreateTable
CREATE TABLE "FarmLayout" (
    "farmId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FarmLayout_pkey" PRIMARY KEY ("farmId")
);

-- CreateTable
CREATE TABLE "FarmZone" (
    "id" TEXT NOT NULL,
    "farmId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "x" DOUBLE PRECISION NOT NULL,
    "y" DOUBLE PRECISION NOT NULL,
    "width" DOUBLE PRECISION NOT NULL,
    "height" DOUBLE PRECISION NOT NULL,
    "capacity" INTEGER,
    "status" TEXT NOT NULL,
    "notes" TEXT,
    "sortOrder" INTEGER NOT NULL,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "FarmZone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FarmMapImage" (
    "farmId" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "data" BYTEA NOT NULL,

    CONSTRAINT "FarmMapImage_pkey" PRIMARY KEY ("farmId")
);

-- CreateIndex
CREATE INDEX "FarmZone_farmId_archivedAt_sortOrder_idx" ON "FarmZone"("farmId", "archivedAt", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "FarmZone_farmId_id_key" ON "FarmZone"("farmId", "id");

-- CreateIndex
CREATE INDEX "Horse_farmId_zoneId_idx" ON "Horse"("farmId", "zoneId");

-- CreateIndex
CREATE UNIQUE INDEX "CareCompletion_completionRequestId_key" ON "CareCompletion"("completionRequestId");

-- CreateIndex
CREATE INDEX "FarmTask_farmId_zoneId_idx" ON "FarmTask"("farmId", "zoneId");

-- AddForeignKey
ALTER TABLE "Horse" ADD CONSTRAINT "Horse_farmId_zoneId_fkey" FOREIGN KEY ("farmId", "zoneId") REFERENCES "FarmZone"("farmId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "FarmTask" ADD CONSTRAINT "FarmTask_farmId_zoneId_fkey" FOREIGN KEY ("farmId", "zoneId") REFERENCES "FarmZone"("farmId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "FarmLayout" ADD CONSTRAINT "FarmLayout_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "Farm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FarmZone" ADD CONSTRAINT "FarmZone_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "FarmLayout"("farmId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FarmMapImage" ADD CONSTRAINT "FarmMapImage_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "FarmLayout"("farmId") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Horse" ADD CONSTRAINT "Horse_zone_requires_farm" CHECK ("zoneId" IS NULL OR "farmId" IS NOT NULL);
ALTER TABLE "FarmLayout" ADD CONSTRAINT "FarmLayout_version_positive" CHECK ("version" >= 1);
ALTER TABLE "FarmZone" ADD CONSTRAINT "FarmZone_geometry_bounds"
  CHECK ("x" >= 0 AND "y" >= 0 AND "width" >= 3 AND "height" >= 3 AND "x" + "width" <= 100 AND "y" + "height" <= 100);
ALTER TABLE "FarmZone" ADD CONSTRAINT "FarmZone_capacity_bounds" CHECK ("capacity" BETWEEN 0 AND 1000);
ALTER TABLE "FarmMapImage" ADD CONSTRAINT "FarmMapImage_size_limit" CHECK (octet_length("data") BETWEEN 1 AND 786432);

-- The workspace uses its scoped server-side Prisma connection.
DO $$ DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['FarmLayout', 'FarmZone', 'FarmMapImage']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('REVOKE ALL ON %I FROM PUBLIC', table_name);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL ON %I FROM anon', table_name);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE format('REVOKE ALL ON %I FROM authenticated', table_name);
    END IF;
    EXECUTE format('CREATE POLICY reinwell_server_only ON %I FOR ALL TO postgres USING (true) WITH CHECK (true)', table_name);
  END LOOP;
END $$;

COMMIT;
