-- AlterTable
ALTER TABLE "marketing_campaign" ADD COLUMN     "greetByName" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "suggestProducts" BOOLEAN NOT NULL DEFAULT false;
