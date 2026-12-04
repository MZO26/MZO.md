import z from "zod";

const ZoomActionSchema = z.enum(["get", "in", "out", "reset"]);

const MenuTypeSchema = z.enum(["table", "text", "note"]);

const ExternalUrlSchema = z.url({
  protocol: /^(https?|appimg)$/,
});

type Url = z.infer<typeof ExternalUrlSchema>;
type ZoomAction = z.infer<typeof ZoomActionSchema>;
type MenuType = z.infer<typeof MenuTypeSchema>;

export {
  ExternalUrlSchema,
  MenuTypeSchema,
  ZoomActionSchema,
  type MenuType,
  type Url,
  type ZoomAction,
};
