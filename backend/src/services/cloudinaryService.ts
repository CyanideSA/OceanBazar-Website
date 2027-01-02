import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'dmtafp1fi',
  api_key:    process.env.CLOUDINARY_API_KEY    || '973898168493724',
  api_secret: process.env.CLOUDINARY_API_SECRET || 'H4Ny1VLhzvb1dwEG2u_yKIWs2_M',
});

export interface UploadResult {
  url: string;
  secureUrl: string;
  publicId: string;
  resourceType?: string;
  width?: number;
  height?: number;
  format?: string;
  bytes?: number;
  duration?: number; // for videos
}

// ─── Core upload helper ───────────────────────────────────────────────────────

/** Detect GIF87a / GIF89a magic bytes so animated GIFs never get stripped or synchronously re-encoded by Cloudinary. */
function isGifBuffer(buffer: Buffer): boolean {
  if (!buffer || buffer.length < 6) return false;
  const sig = buffer.toString('ascii', 0, 6);
  return sig === 'GIF87a' || sig === 'GIF89a';
}

export async function uploadMedia(
  buffer: Buffer,
  folder: string,
  options: {
    publicId?: string;
    transformation?: object;
    resourceType?: 'image' | 'video' | 'auto';
    allowedFormats?: string[];
  } = {}
): Promise<UploadResult> {
  const isGif = isGifBuffer(buffer);
  const resourceType = isGif ? 'image' : (options.resourceType || 'auto');
  const cleanFolder = String(folder || 'media').replace(/^\/+|\/+$/g, '') || 'media';
  const targetFolder = cleanFolder.startsWith('bloomingbuy/') ? cleanFolder : `bloomingbuy/${cleanFolder}`;

  // Cloudinary rejects `fetch_format: 'auto'` on video uploads and synchronous `quality: 'auto'`
  // transformations can fail or flatten animated GIFs. Preserve animated GIFs natively.
  const safeTransformation = isGif ? undefined : options.transformation;
  const uploadOpts: Record<string, unknown> = {
    folder: targetFolder,
    resource_type: resourceType,
    overwrite: true,
    ...(options.publicId ? { public_id: options.publicId } : {}),
    ...(safeTransformation ? { transformation: safeTransformation } : {}),
    ...(options.allowedFormats ? { allowed_formats: options.allowedFormats } : {}),
  };

  if (resourceType === 'image' && !isGif) {
    uploadOpts.quality = 'auto';
  } else if (resourceType === 'video') {
    uploadOpts.chunk_size = 6_000_000;
  }

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      uploadOpts as any,
      (error, result) => {
        if (error) {
          const msg =
            (error as { message?: string })?.message ||
            (error as { error?: { message?: string } })?.error?.message ||
            'Cloudinary upload failed';
          const wrapped = new Error(msg);
          (wrapped as { http_code?: number }).http_code = (error as { http_code?: number })?.http_code;
          return reject(wrapped);
        }
        if (!result) {
          return reject(new Error('Cloudinary returned an empty upload response'));
        }
        const r = result as UploadApiResponse;
        resolve({
          url: r.url,
          secureUrl: r.secure_url,
          publicId: r.public_id,
          resourceType: r.resource_type,
          width: r.width,
          height: r.height,
          format: r.format,
          bytes: r.bytes,
          duration: (r as any).duration,
        });
      }
    );
    uploadStream.on('error', (err) => reject(err instanceof Error ? err : new Error(String(err))));
    uploadStream.end(buffer);
  });
}

/** @deprecated Use uploadMedia instead */
export async function uploadImage(buffer: Buffer, folder: string, options: { publicId?: string; transformation?: object } = {}): Promise<UploadResult> {
  return uploadMedia(buffer, folder, { ...options, resourceType: 'image' });
}

// ─── Specific upload helpers ──────────────────────────────────────────────────

export async function uploadProductImage(buffer: Buffer, productId: string, index: number): Promise<UploadResult> {
  const isGif = isGifBuffer(buffer);
  return uploadMedia(buffer, 'products', {
    publicId: `${productId}-${index}`,
    resourceType: 'image',
    ...(isGif ? {} : { transformation: { quality: 'auto', fetch_format: 'auto' } }),
  });
}

export async function uploadReviewMedia(buffer: Buffer, reviewId: string, index: number): Promise<UploadResult> {
  // Supports both images and short videos (≤ 30s)
  return uploadMedia(buffer, 'reviews', {
    publicId: `${reviewId}-${index}`,
    resourceType: 'auto',
    allowedFormats: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'mp4', 'mov', 'webm'],
    transformation: { quality: 'auto' },
  });
}

export async function uploadLogo(buffer: Buffer, type: 'dark' | 'light' | 'favicon'): Promise<UploadResult> {
  return uploadMedia(buffer, 'logos', {
    publicId: `logo-${type}`,
    resourceType: 'image',
    transformation: { quality: 'auto', fetch_format: 'auto' },
  });
}

export async function uploadProfilePhoto(buffer: Buffer, userId: string): Promise<UploadResult> {
  return uploadMedia(buffer, 'profiles', {
    publicId: `user-${userId}`,
    resourceType: 'image',
    transformation: { width: 400, height: 400, crop: 'fill', gravity: 'face', quality: 'auto' },
  });
}

export async function deleteImage(publicId: string, resourceType: 'image' | 'video' = 'image') {
  const id = String(publicId || '').replace(/^\/+/, '').replace(/\.[a-z0-9]+$/i, '');
  const primary = await cloudinary.uploader.destroy(id, { resource_type: resourceType, invalidate: true });
  if (String((primary as { result?: string })?.result || '') === 'not found' && resourceType === 'image') {
    return cloudinary.uploader.destroy(id, { resource_type: 'video', invalidate: true });
  }
  return primary;
}

/** Parse Cloudinary public_id from a secure URL (description images, assets). */
export function cloudinaryPublicIdFromUrl(url: string): string {
  try {
    const path = new URL(url).pathname;
    const parts = path.split('/upload/');
    if (parts.length < 2) return '';
    const segs = parts[1].split('/').filter(Boolean);
    while (segs.length) {
      const head = segs[0];
      if (/^v\d+$/.test(head)) {
        segs.shift();
        continue;
      }
      if (/[,]|^(c|w|h|f|q|fl|g|x|y|dpr|ar|bo|b|e|o|r|t)_/.test(head)) {
        segs.shift();
        continue;
      }
      break;
    }
    if (!segs.length) return '';
    segs[segs.length - 1] = segs[segs.length - 1].replace(/\.[a-z0-9]+$/i, '');
    return segs.join('/');
  } catch {
    return '';
  }
}

