import { rm } from 'node:fs/promises';
import { Response } from 'express';
import { ChatService } from 'src/services/chat.service';
import { ChatRequest } from 'src/types/chat-account';
import { SuccessResponse } from 'src/utils/success.response';
import { readImageUpload } from 'src/validators/chat-image.validator';

export class ChatController {
  constructor(
    private readonly service: Pick<
      ChatService,
      'send' | 'sendImage' | 'deleteMessage' | 'setMessageLike' | 'markRead'
    >,
  ) {}

  send = async (req: ChatRequest, res: Response) => {
    const conversationId = req.params.conversationId!;
    const { uid } = req.chatUser;
    const pending = req.is('multipart/form-data')
      ? readImageUpload(req).then((input) => this.service.sendImage(conversationId, uid, input))
      : this.service.send(conversationId, uid, req.body);
    const data = await pending.finally(async () => {
      if (req.file) await rm(req.file.path, { force: true });
    });
    return new SuccessResponse({ data, statusCode: data.duplicate ? 200 : 201 }).send(res);
  };

  deleteMessage = async (req: ChatRequest, res: Response) => {
    const data = await this.service.deleteMessage(
      req.params.conversationId!,
      req.chatUser.uid,
      req.params.messageId!,
    );
    return new SuccessResponse({ data }).send(res);
  };

  setMessageLike = (liked: boolean) => async (req: ChatRequest, res: Response) => {
    const data = await this.service.setMessageLike(
      req.params.conversationId!,
      req.chatUser.uid,
      req.params.messageId!,
      liked,
    );
    return new SuccessResponse({ data }).send(res);
  };

  markRead = async (req: ChatRequest, res: Response) => {
    const data = await this.service.markRead(
      req.params.conversationId!,
      req.chatUser.uid,
      req.body.throughMessageId,
    );
    return new SuccessResponse({ data }).send(res);
  };
}
