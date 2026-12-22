-- CreateTable
CREATE TABLE "marketing_product_embedding" (
    "productId" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "textHash" TEXT NOT NULL,
    "vector" REAL[],
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "marketing_product_embedding_pkey" PRIMARY KEY ("productId")
);
