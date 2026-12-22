-- AlterTable
ALTER TABLE "marketing_experiment" ADD COLUMN     "creative" JSONB,
ADD COLUMN     "hypothesis" TEXT,
ADD COLUMN     "offerId" TEXT,
ADD COLUMN     "promotionId" TEXT;
