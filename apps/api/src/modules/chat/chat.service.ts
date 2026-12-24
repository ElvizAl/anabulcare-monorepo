import {
  cancelConversationRun,
} from "./chat.registry";
import { HTTPException } from "hono/http-exception";
import { createMemoryScopeKey } from "@anvia/core/memory";

import { prisma } from "@anvia/db";
import { generateTitle } from "@anvia/agents";

import type {
  CreateConversationInput,
  ListConversationInput,
  RenameConversationInput,
  PinConversationInput,
  ArchiveConversationInput,
} from "@anvia/shared";

export async function createConversation(
  userId: string,
  input: CreateConversationInput,
) {
  if (input.catId) {
    const cat = await prisma.cat.findFirst({
      where: {
        id: input.catId,
        userId,
      },

      select: {
        id: true,
      },
    });

    if (!cat) {
      throw new HTTPException(404, {
        message: "Kucing tidak ditemukan",
      });
    }
  }

  return prisma.conversation.create({
    data: {
      userId,
      mode: input.mode,
      catId: input.catId ?? null,
    },
  });
}

export async function listConversations(
  userId: string,
  input: ListConversationInput,
) {
  const { q, page, limit, archived } = input;

  const where = {
    userId,

    archivedAt: archived
      ? { not: null }
      : null,

    ...(q && {
      OR: [
        { title: { contains: q, mode: "insensitive" as const } },
        { cat: { is: { userId, name: { contains: q, mode: "insensitive" as const } } } },
      ],
    }),
  };

  const [data, total] = await prisma.$transaction([
    prisma.conversation.findMany({
      where,

      select: {
        id: true,
        title: true,
        mode: true,
        catId: true,
        pinnedAt: true,
        archivedAt: true,
        lastMessageAt: true,
        createdAt: true,
      },

      orderBy: [
        {
          pinnedAt: {
            sort: "desc",
            nulls: "last",
          },
        },
        {
          lastMessageAt: "desc",
        },
        {
          id: "desc",
        },
      ],

      skip: (page - 1) * limit,
      take: limit,
    }),

    prisma.conversation.count({
      where,
    }),
  ]);

  return {
    data,

    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
    },
  };
}


export async function getConversation(
  userId: string,
  conversationId: string,
) {
  const conversation = await prisma.conversation.findFirst({
    where: {
      id: conversationId,
      userId,
    },

    include: {
      cat: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  if (!conversation) {
    throw new HTTPException(404, {
      message: "Percakapan tidak ditemukan",
    });
  }

  return conversation;
}

export async function renameConversation(
  userId: string,
  conversationId: string,
  input: RenameConversationInput,
) {
  await getConversation(userId, conversationId);

  return prisma.conversation.update({
    where: {
      id: conversationId,
      userId,
    },

    data: {
      title: input.title,
      titleStatus: "MANUAL",
    },
  });
}

export async function pinConversation(
  userId: string,
  conversationId: string,
  input: PinConversationInput,
) {
  await getConversation(userId, conversationId);

  return prisma.conversation.update({
    where: {
      id: conversationId,
      userId,
    },

    data: {
      pinnedAt: input.pinned
        ? new Date()
        : null,
    },
  });
}

export async function archiveConversation(
  userId: string,
  conversationId: string,
  input: ArchiveConversationInput,
) {
  await getConversation(userId, conversationId);

  return prisma.conversation.update({
    where: {
      id: conversationId,
      userId,
    },

    data: {
      archivedAt: input.archived
        ? new Date()
        : null,
    },
  });
}

export async function generateConversationTitle(
  userId: string,
  conversationId: string,
  message: string,
) {
  const claimed = await prisma.conversation.updateMany({
    where: {
      id: conversationId,
      userId,
      titleStatus: "PENDING",
    },

    data: {
      titleStatus: "GENERATING",
    },
  });

  if (claimed.count === 0) {
    return;
  }

  try {
    const title = await generateTitle(message);

    await prisma.conversation.updateMany({
      where: {
        id: conversationId,
        userId,
        titleStatus: "GENERATING",
      },

      data: title
        ? {
            title,
            titleStatus: "GENERATED",
          }
        : {
            titleStatus: "FAILED",
          },
    });
  } catch {
    await prisma.conversation.updateMany({
      where: {
        id: conversationId,
        userId,
        titleStatus: "GENERATING",
      },

      data: {
        titleStatus: "FAILED",
      },
    });
  }
}

export async function touchConversation(
  userId: string,
  conversationId: string,
) {
  return prisma.conversation.updateMany({
    where: {
      id: conversationId,
      userId,
    },

    data: {
      lastMessageAt: new Date(),
    },
  });
}

export async function deleteConversation(
  userId: string,
  conversationId: string,
) {
  await cancelConversationRun(conversationId, userId);
  const scopeKey = createMemoryScopeKey({
    scope: {
      userId,
      sessionId: conversationId,
    },
  });

  return prisma.$transaction(async (tx) => {
    const deleted = await tx.conversation.deleteMany({
      where: {
        id: conversationId,
        userId,
      },
    });

    if (deleted.count === 0) {
      throw new HTTPException(404, {
        message: "Percakapan tidak ditemukan",
      });
    }

    await tx.agentMemoryWrite.deleteMany({
      where: {
        scopeKey,
      },
    });

    await tx.agentMemorySession.deleteMany({
      where: {
        scopeKey,
      },
    });

    return {
      message: "Percakapan berhasil dihapus",
    };
  });
}

export async function deleteAllConversations(
  userId: string,
) {
  const activeConversations =
    await prisma.conversation.findMany({
      where: {
        userId,
      },
  
      select: {
        id: true,
      },
    });
  
  await Promise.all(
    activeConversations.map(({ id }) =>
      cancelConversationRun(id, userId),
    ),
  );
  return prisma.$transaction(async (tx) => {
    const conversations = await tx.conversation.findMany({
      where: {
        userId,
      },

      select: {
        id: true,
      },
    });

    const ids = conversations.map(
      (conversation) => conversation.id,
    );

    const scopeKeys = ids.map((sessionId) =>
      createMemoryScopeKey({
        scope: {
          userId,
          sessionId,
        },
      }),
    );

    await tx.agentMemoryWrite.deleteMany({
      where: {
        scopeKey: {
          in: scopeKeys,
        },
      },
    });

    await tx.agentMemorySession.deleteMany({
      where: {
        scopeKey: {
          in: scopeKeys,
        },
      },
    });

    const result = await tx.conversation.deleteMany({
      where: {
        userId,
        id: {
          in: ids,
        },
      },
    });

    return {
      message: "Seluruh percakapan berhasil dihapus",
      count: result.count,
    };
  });
}
