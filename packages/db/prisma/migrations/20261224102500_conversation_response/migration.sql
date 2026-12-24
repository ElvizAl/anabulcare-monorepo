CREATE TABLE "conversation_responses" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "citations" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conversation_responses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "conversation_responses_conversationId_createdAt_idx" ON "conversation_responses"("conversationId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "conversation_responses_conversationId_runId_key" ON "conversation_responses"("conversationId", "runId");

-- AddForeignKey
ALTER TABLE "conversation_responses" ADD CONSTRAINT "conversation_responses_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
