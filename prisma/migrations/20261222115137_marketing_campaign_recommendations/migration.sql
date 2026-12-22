-- CreateTable
CREATE TABLE "marketing_campaign_recommendation" (
    "campaignId" TEXT NOT NULL,
    "sourceProductId" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "productIds" TEXT[],

    CONSTRAINT "marketing_campaign_recommendation_pkey" PRIMARY KEY ("campaignId","sourceProductId")
);

-- AddForeignKey
ALTER TABLE "marketing_campaign_recommendation" ADD CONSTRAINT "marketing_campaign_recommendation_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "marketing_campaign"("campaignId") ON DELETE CASCADE ON UPDATE CASCADE;
