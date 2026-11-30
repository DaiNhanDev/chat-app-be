import { createHash, randomUUID } from 'node:crypto';
import { mkdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import {
  CHAT_IMAGE_URL_PATH,
  imageDirectory,
  imagePublicOrigin,
} from 'src/configs/chat-upload.config';
import { MessageImageContentType } from 'src/types/chat';

const directoryKey = (id: string) => createHash('sha256').update(id).digest('hex');
const roomDirectory = (conversationId: string) =>
  join(imageDirectory, directoryKey(conversationId));
const messageDirectory = (conversationId: string, messageId: string) =>
  join(roomDirectory(conversationId), directoryKey(messageId));
const extensions: Record<MessageImageContentType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
export const chatImageFiles = {
  async publish(
    conversationId: string,
    messageId: string,
    stagedPath: string,
    contentType: MessageImageContentType,
  ) {
    const filename = `${randomUUID()}.${extensions[contentType]}`;
    const url = `${imagePublicOrigin()}${CHAT_IMAGE_URL_PATH}/${directoryKey(conversationId)}/${directoryKey(messageId)}/${filename}`;
    const directory = messageDirectory(conversationId, messageId);
    const path = join(directory, filename);
    await mkdir(directory, { recursive: true });
    await rename(stagedPath, path);
    return { url, path };
  },

  deleteForMessage(conversationId: string, messageId: string) {
    return rm(messageDirectory(conversationId, messageId), { recursive: true, force: true });
  },

  deleteForRoom(conversationId: string) {
    return rm(roomDirectory(conversationId), { recursive: true, force: true });
  },
};
