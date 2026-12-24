-- CreateEnum
CREATE TYPE "ChatMode" AS ENUM ('GENERAL', 'CONSULTATION');

-- CreateEnum
CREATE TYPE "TitleStatus" AS ENUM ('PENDING', 'GENERATING', 'GENERATED', 'MANUAL', 'FAILED');

-- CreateTable
CREATE TABLE "Conversation" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "catId" TEXT,
    "title" TEXT NOT NULL DEFAULT 'Chat baru',
    "titleStatus" "TitleStatus" NOT NULL DEFAULT 'PENDING',
    "mode" "ChatMode" NOT NULL DEFAULT 'GENERAL',
    "pinnedAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Conversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentMemorySession" (
    "id" TEXT NOT NULL,
    "scopeKey" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "userId" TEXT,
    "metadata" JSONB NOT NULL,
    "compactionState" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgentMemorySession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentMemoryMessage" (
    "id" TEXT NOT NULL,
    "memorySessionId" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "turn" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "role" TEXT NOT NULL,
    "message" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgentMemoryMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentMemoryError" (
    "id" TEXT NOT NULL,
    "memorySessionId" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "error" JSONB NOT NULL,
    "messages" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgentMemoryError_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentMemoryWrite" (
    "id" TEXT NOT NULL,
    "scopeKey" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgentMemoryWrite_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Conversation_userId_archivedAt_lastMessageAt_idx" ON "Conversation"("userId", "archivedAt", "lastMessageAt");

-- CreateIndex
CREATE INDEX "Conversation_userId_pinnedAt_idx" ON "Conversation"("userId", "pinnedAt");

-- CreateIndex
CREATE INDEX "Conversation_catId_idx" ON "Conversation"("catId");

-- CreateIndex
CREATE UNIQUE INDEX "AgentMemorySession_scopeKey_key" ON "AgentMemorySession"("scopeKey");

-- CreateIndex
CREATE INDEX "AgentMemorySession_sessionId_userId_idx" ON "AgentMemorySession"("sessionId", "userId");

-- CreateIndex
CREATE INDEX "AgentMemoryMessage_runId_idx" ON "AgentMemoryMessage"("runId");

-- CreateIndex
CREATE UNIQUE INDEX "AgentMemoryMessage_memorySessionId_position_key" ON "AgentMemoryMessage"("memorySessionId", "position");

-- CreateIndex
CREATE INDEX "AgentMemoryError_runId_idx" ON "AgentMemoryError"("runId");

-- CreateIndex
CREATE UNIQUE INDEX "AgentMemoryWrite_scopeKey_idempotencyKey_key" ON "AgentMemoryWrite"("scopeKey", "idempotencyKey");

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_catId_fkey" FOREIGN KEY ("catId") REFERENCES "Cat"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentMemoryMessage" ADD CONSTRAINT "AgentMemoryMessage_memorySessionId_fkey" FOREIGN KEY ("memorySessionId") REFERENCES "AgentMemorySession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentMemoryError" ADD CONSTRAINT "AgentMemoryError_memorySessionId_fkey" FOREIGN KEY ("memorySessionId") REFERENCES "AgentMemorySession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
