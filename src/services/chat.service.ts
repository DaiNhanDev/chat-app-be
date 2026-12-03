import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { rm } from 'node:fs/promises';
import { chatImageFiles } from 'src/repositories/chat-image-files.repository';
import { ChatRepository } from 'src/repositories/chat.repository';
import { PushService } from 'src/services/push.service';
import { MessageImage, SendImageInput, SendMessageInput } from 'src/types/chat';
import { ConflictRequestError, ForbiddenError, NotFoundError } from 'src/utils/error.response';
import { logger } from 'src/utils/logger';

export class ChatService {
  constructor(
    private readonly repository: Pick<
      ChatRepository,
      'save' | 'deleteMessage' | 'setMessageLike' | 'markRead' | 'requireRoomMember'
    >,
    private readonly push: Pick<PushService, 'notify'>,
  ) {}

  async send(
    conversationId: string,
    uid: string,
    input: SendMessageInput & { image?: MessageImage },
  ) {
    const saved = await this.repository.save(conversationId, uid, input);
    if (!saved.duplicate) {
      try {
        await this.push.notify({
          conversationId,
          messageId: saved.message.id,
          senderId: uid,
          recipientIds: saved.recipientIds,
        });
      } catch {
        logger.error('Push failed after message commit', {
          conversationId,
          messageId: saved.message.id,
        });
      }
    }
    return { message: saved.message, duplicate: saved.duplicate };
  }

  async sendImage(conversationId: string, uid: string, input: SendImageInput) {
    const { path, size, contentType, ...message } = input;
    const { clientMessageId, text } = message;
    await this.repository.requireRoomMember(conversationId, uid);
    const hash = createHash('sha256').update(
      JSON.stringify([conversationId, clientMessageId, uid, text]),
    );
    for await (const chunk of createReadStream(path)) hash.update(chunk);
    const published = await chatImageFiles.publish(
      conversationId,
      clientMessageId,
      path,
      contentType,
    );
    const image = { id: hash.digest('hex'), url: published.url, contentType, size };
    try {
      const result = await this.send(conversationId, uid, { ...message, image });
      if (result.duplicate) await rm(published.path, { force: true });
      return result;
    } catch (error) {
      // Definite rejections cannot reference these bytes. Keep them on an unknown commit outcome for retry.
      if (
        error instanceof ConflictRequestError ||
        error instanceof ForbiddenError ||
        error instanceof NotFoundError
      ) {
        await rm(published.path, { force: true });
      }
      throw error;
    }
  }

  async deleteMessage(conversationId: string, uid: string, messageId: string) {
    await this.repository.deleteMessage(conversationId, uid, messageId);
    await chatImageFiles.deleteForMessage(conversationId, messageId);
    return { messageId, deleted: true };
  }

  setMessageLike(conversationId: string, uid: string, messageId: string, liked: boolean) {
    return this.repository.setMessageLike(conversationId, uid, messageId, liked);
  }

  markRead(conversationId: string, uid: string, messageId: string) {
    return this.repository.markRead(conversationId, uid, messageId);
  }
}
