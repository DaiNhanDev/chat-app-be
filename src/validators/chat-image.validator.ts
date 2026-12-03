import { open } from 'node:fs/promises';
import { Request } from 'express';
import { MAX_MESSAGE_IMAGE_BYTES } from 'src/constants/chat-image';
import { IMAGE_ONLY_MESSAGE_TEXT } from 'src/constants/chat-message';
import { ERROR_MESSAGE } from 'src/constants/error.message';
import { MessageImageContentType, SendImageInput } from 'src/types/chat';
import {
  BadRequestError,
  PayloadTooLargeError,
  ValidationErrorCustom,
} from 'src/utils/error.response';
import { chatSchemas } from 'src/validators/chat.validator';

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function imageContentType(bytes: Buffer): MessageImageContentType | undefined {
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return 'image/jpeg';
  if (
    bytes.length >= 24 &&
    bytes.subarray(0, 8).equals(pngSignature) &&
    bytes.toString('ascii', 12, 16) === 'IHDR'
  )
    return 'image/png';
  if (
    bytes.length >= 20 &&
    bytes.toString('ascii', 0, 4) === 'RIFF' &&
    bytes.toString('ascii', 8, 12) === 'WEBP' &&
    ['VP8 ', 'VP8L', 'VP8X'].includes(bytes.toString('ascii', 12, 16))
  )
    return 'image/webp';
  return undefined;
}

export async function readImageUpload(req: Request): Promise<SendImageInput> {
  const file = req.file;
  if (!file || file.size === 0)
    throw new BadRequestError(ERROR_MESSAGE.INVALID_IMAGE, 'An image file is required');
  if (file.size > MAX_MESSAGE_IMAGE_BYTES) throw new PayloadTooLargeError();

  const { error, value } = chatSchemas.imageMessage.validate(req.body);
  if (error) throw new ValidationErrorCustom(error);

  const handle = await open(file.path, 'r');
  const signature = Buffer.alloc(24);
  let contentType: MessageImageContentType | undefined;
  try {
    const { bytesRead } = await handle.read(signature, 0, signature.length, 0);
    contentType = imageContentType(signature.subarray(0, bytesRead));
  } finally {
    await handle.close();
  }
  if (!contentType)
    throw new BadRequestError(ERROR_MESSAGE.INVALID_IMAGE, 'Image must be JPEG, PNG or WebP');

  return {
    clientMessageId: value.clientMessageId,
    text: value.text || IMAGE_ONLY_MESSAGE_TEXT,
    ...(value.replyToId !== undefined && { replyToId: value.replyToId }),
    path: file.path,
    size: file.size,
    contentType,
  };
}
