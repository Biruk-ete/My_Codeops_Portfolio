import { UnprocessableEntityException } from '@nestjs/common';
import sharp from 'sharp';
import { ImageProcessingService } from './image-processing.service';

describe('ImageProcessingService', () => {
  let service: ImageProcessingService;

  beforeEach(() => {
    service = new ImageProcessingService();
  });

  async function createImage(
    format: 'jpeg' | 'png' | 'webp',
    width = 100,
    height = 100,
  ): Promise<Buffer> {
    return sharp({
      create: {
        width,
        height,
        channels: 3,
        background: { r: 255, g: 0, b: 0 },
      },
    })
      .toFormat(format)
      .toBuffer();
  }

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it.each([
    ['JPEG', 'jpeg', 'image/jpeg'],
    ['PNG', 'png', 'image/png'],
    ['WebP', 'webp', 'image/webp'],
  ] as const)(
    'should process a valid %s image',
    async (_name, format, mimeType) => {
      const buffer = await createImage(format);

      const result = await service.process(buffer, mimeType);

      expect((await sharp(result.fullImage).metadata()).format).toBe('webp');
      expect((await sharp(result.thumbnail).metadata()).format).toBe('webp');
    },
  );

  it('should keep the full image within 1200 x 800', async () => {
    const buffer = await createImage('jpeg', 2000, 1600);

    const result = await service.process(buffer, 'image/jpeg');
    const metadata = await sharp(result.fullImage).metadata();

    expect(metadata.width).toBeLessThanOrEqual(1200);
    expect(metadata.height).toBeLessThanOrEqual(800);
  });

  it('should keep the thumbnail within 320 x 240', async () => {
    const buffer = await createImage('jpeg', 100, 80);

    const result = await service.process(buffer, 'image/jpeg');
    const metadata = await sharp(result.thumbnail).metadata();

    expect(metadata.width).toBeLessThanOrEqual(320);
    expect(metadata.height).toBeLessThanOrEqual(240);
  });

  it('should remove metadata from processed images', async () => {
    const buffer = await createImage('jpeg');

    const result = await service.process(buffer, 'image/jpeg');

    const fullMetadata = await sharp(result.fullImage).metadata();
    const thumbnailMetadata = await sharp(result.thumbnail).metadata();

    expect(fullMetadata.exif).toBeUndefined();
    expect(thumbnailMetadata.exif).toBeUndefined();
  });

  it('should reject a PHP file disguised as a JPEG', async () => {
    const phpBuffer = Buffer.from('<?php echo "Hello"; ?>');

    await expect(service.process(phpBuffer, 'image/jpeg')).rejects.toThrow(
      UnprocessableEntityException,
    );
  });

  it('should reject a MIME type that does not match the actual image', async () => {
    const jpegBuffer = await createImage('jpeg');

    await expect(service.process(jpegBuffer, 'image/png')).rejects.toThrow(
      UnprocessableEntityException,
    );
  });

  it('should reject an unsupported file format', async () => {
    const textBuffer = Buffer.from('This is not an image');

    await expect(service.process(textBuffer, 'text/plain')).rejects.toThrow(
      UnprocessableEntityException,
    );
  });
});
