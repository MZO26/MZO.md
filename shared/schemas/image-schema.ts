import z from "zod";

const IMG_HASH_REGEX = /^[a-f0-9]{64}\.[a-z0-9]+$/i;

const IMG_URL_REGEX = /^appimg:\/\/\/([a-f0-9]{64})(?:\.[a-z0-9]+)?$/i;

const ImagePayloadSchema = z.object({
  extension: z.enum(["jpeg", "png", "webp"]).default("webp"),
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
