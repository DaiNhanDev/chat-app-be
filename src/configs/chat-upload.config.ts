import { join } from 'node:path';
import { env } from 'src/configs/env.config';

export const CHAT_IMAGE_URL_PATH = '/uploads/images';
export const imageDirectory = join(env.uploadDirectory, 'images');
export const imageStagingDirectory = join(env.uploadDirectory, '.staging');

export function imagePublicOrigin(): string {
  const url = new URL(
    env.publicUrl || (env.nodeEnv !== 'production' ? `http://localhost:${env.port}` : ''),
  );
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  )
    throw new Error('PUBLIC_URL must be an HTTP or HTTPS origin');
  return url.origin;
}
