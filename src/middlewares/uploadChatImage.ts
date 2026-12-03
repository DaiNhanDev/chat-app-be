import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { RequestHandler } from 'express';
import multer from 'multer';
import { imageStagingDirectory } from 'src/configs/chat-upload.config';
import { MAX_MESSAGE_IMAGE_BYTES } from 'src/constants/chat-image';
import { ERROR_MESSAGE } from 'src/constants/error.message';
import { BadRequestError, PayloadTooLargeError } from 'src/utils/error.response';

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => {
    void mkdir(imageStagingDirectory, { recursive: true, mode: 0o700 }).then(
      () => callback(null, imageStagingDirectory),
      (error: Error) => callback(error, imageStagingDirectory),
    );
  },
  filename: (_req, _file, callback) => callback(null, randomUUID()),
});

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_MESSAGE_IMAGE_BYTES,
    files: 1,
    fields: 3,
    parts: 4,
    fieldSize: 16_000,
    fieldNameSize: 32,
    fieldNestingDepth: 0,
  },
}).single('image');

export const uploadChatImage: RequestHandler = (req, res, next) => {
  upload(req, res, (error?: unknown) => {
    if (!error) return next();
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      return next(new PayloadTooLargeError());
    }
    if (error instanceof multer.MulterError || (error instanceof Error && !('code' in error))) {
      return next(new BadRequestError(ERROR_MESSAGE.BAD_REQUEST, 'Invalid multipart image upload'));
    }
    return next(error);
  });
};
