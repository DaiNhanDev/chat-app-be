import { Request } from 'express';
import { MESSAGE_IMAGE_CONTENT_TYPES } from 'src/constants/chat-image';

export interface FirebaseRequest extends Request {
  firebaseUser: { uid: string };
}

export interface SendMessageInput {
  text: string;
  clientMessageId: string;
}

export type MessageImageContentType = (typeof MESSAGE_IMAGE_CONTENT_TYPES)[number];

export interface MessageImage {
  id: string;
  contentType: MessageImageContentType;
  size: number;
  url: string;
}

export interface SendImageInput extends SendMessageInput {
  path: string;
  size: number;
  contentType: MessageImageContentType;
}

export interface StoredMessage {
  senderId: string;
  text: string;
  createdAt: number;
  sequence?: number;
  likes?: Record<string, true>;
  image?: MessageImage;
}

export interface RoomReadState {
  through: number;
  unreadCount: number;
}

export interface RoomReadInfo {
  memberIds: Record<string, boolean>;
  readState?: Record<string, RoomReadState>;
  unreadRevision?: number;
}

export interface ChatRoom {
  info: RoomReadInfo & {
    messageSequence?: number;
    [field: string]: unknown;
  };
  messages?: Record<string, StoredMessage>;
  deletedMessages?: Record<string, string>;
  [field: string]: unknown;
}

export interface SavedMessage {
  message: StoredMessage & { id: string };
  duplicate: boolean;
  recipientIds: string[];
}
