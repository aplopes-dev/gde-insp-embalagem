-- CreateTable
CREATE TABLE "BlisterCapacityChange" (
    "id" TEXT NOT NULL,
    "blisterTypeId" INTEGER NOT NULL,
    "userId" TEXT NOT NULL,
    "previousSlots" INTEGER NOT NULL,
    "previousLimitPerBox" INTEGER NOT NULL,
    "newSlots" INTEGER NOT NULL,
    "newLimitPerBox" INTEGER NOT NULL,
    "jerpSlots" INTEGER,
    "jerpLimitPerBox" INTEGER,
    "jerpOpRef" TEXT,
    "jerpReadError" TEXT,
    "pendingOpCount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BlisterCapacityChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BlisterCapacityChange_blisterTypeId_idx" ON "BlisterCapacityChange"("blisterTypeId");

-- CreateIndex
CREATE INDEX "BlisterCapacityChange_createdAt_idx" ON "BlisterCapacityChange"("createdAt");

-- AddForeignKey
ALTER TABLE "BlisterCapacityChange" ADD CONSTRAINT "BlisterCapacityChange_blisterTypeId_fkey" FOREIGN KEY ("blisterTypeId") REFERENCES "BlisterType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BlisterCapacityChange" ADD CONSTRAINT "BlisterCapacityChange_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
