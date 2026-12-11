import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { fileTypeFromBuffer } from 'file-type';
import sharp from 'sharp';
import { ALLOWED_IMAGE_MIME_TYPES, IMAGE_PROCESSING } from './upload.constants';

@Injectable()
export class ImageProcessingService {
  async process(
    buffer: Buffer,
    claimedMimeType: string,
  ): Promise<{ fullImage: Buffer; thumbnail: Buffer }> {
    const detectedType = await fileTypeFromBuffer(buffer);

    if (
      !detectedType ||
      !ALLOWED_IMAGE_MIME_TYPES.includes(
        detectedType.mime as (typeof ALLOWED_IMAGE_MIME_TYPES)[number],
      ) ||
      detectedType.mime !== claimedMimeType
    ) {
      throw new UnprocessableEntityException('Invalid image content');
    }

    try {
      const [fullImage, thumbnail] = await Promise.all([
        sharp(buffer)
          .rotate()
          .resize(IMAGE_PROCESSING.full.width, IMAGE_PROCESSING.full.height, {
            fit: 'inside',
            withoutEnlargement: true,
          })
          .webp({ quality: IMAGE_PROCESSING.full.quality })
          .toBuffer(),

        sharp(buffer)
          .rotate()
          .resize(
            IMAGE_PROCESSING.thumbnail.width,
            IMAGE_PROCESSING.thumbnail.height,
            {
              fit: 'cover',
              withoutEnlargement: true,
            },
          )
          .webp({ quality: IMAGE_PROCESSING.thumbnail.quality })
          .toBuffer(),
      ]);

      return { fullImage, thumbnail };
    } catch {
      throw new UnprocessableEntityException(
        'Unable to process uploaded image',
      );
    }
  }
}
