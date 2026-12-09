-- DropForeignKey
ALTER TABLE "problemas" DROP CONSTRAINT "problemas_autorId_fkey";

-- AlterTable
ALTER TABLE "problemas" ALTER COLUMN "autorId" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "problemas" ADD CONSTRAINT "problemas_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
