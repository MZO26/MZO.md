import { MENU_TYPES } from "@shared/shared-constants";
import type { MenuType } from "@shared/shared-types";
import z from "zod";

const ZoomActionSchema = z.enum(["get", "in", "out", "reset"]);

const ExternalUrlSchema = z.url({
  protocol: /^(https?|appimg)$/,
});

type Url = z.infer<typeof ExternalUrlSchema>;
type ZoomAction = z.infer<typeof ZoomActionSchema>;

function isMenuType(value: unknown): value is MenuType {
  return MENU_TYPES.some((type) => type === value);
}

export { ExternalUrlSchema, isMenuType, ZoomActionSchema, type Url, type ZoomAction };
