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

export {
  DbImageSchema,
  ImageHashSchema,
  ImagePayloadsSchema,
  IMG_HASH_REGEX,
  IMG_URL_REGEX,
  type ImagePayload,
};
