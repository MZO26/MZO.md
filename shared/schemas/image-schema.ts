import z from "zod";

const IMG_HASH_REGEX = /^[a-f0-9]{64}\.[a-z0-9]+$/i;

const IMG_URL_REGEX = /^appimg:\/\/\/([a-f0-9]{64})(?:\.[a-z0-9]+)?$/i;

const ALLOWED_EXTENSIONS = ["jpeg", "png", "gif", "webp", "avif", "bmp", "ico"] as const;

const ImagePayloadSchema = z.object({
  extension: z.enum(ALLOWED_EXTENSIONS).default("webp"),
  imageData: z.custom<Uint8Array>((val) => val instanceof Uint8Array),
});

const ImageHashSchema = z.string().regex(IMG_HASH_REGEX);

const DbImageSchema = z.array(ImageHashSchema).default([]);

const ImagePayloadsSchema = z.array(ImagePayloadSchema);

type ImagePayload = z.infer<typeof ImagePayloadSchema>;

type AllowedExtension = (typeof ALLOWED_EXTENSIONS)[number];

const MIME_TO_EXT = {
  "image/jpg": "jpeg",
  "image/jpeg": "jpeg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/bmp": "bmp",
  "image/x-icon": "ico",
  "image/vnd.microsoft.icon": "ico",
} as const satisfies Record<string, AllowedExtension>;

export {
  DbImageSchema,
  ImageHashSchema,
  ImagePayloadsSchema,
  IMG_HASH_REGEX,
  IMG_URL_REGEX,
  MIME_TO_EXT,
  type ImagePayload,
};
