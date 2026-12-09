export const MAX_UPLOAD_SIZE = 2 * 1024 * 1024;

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const IMAGE_PROCESSING = {
  full: {
    width: 1200,
    height: 800,
    quality: 82,
  },
  thumbnail: {
    width: 320,
    height: 240,
    quality: 70,
  },
} as const;
