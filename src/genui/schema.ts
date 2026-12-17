import { z } from "zod";

/**
 * The shape every generated UI node shares. The model (here, a mock agent)
 * decides which components to use; the registry decides how they look.
 */
export interface UINode {
  id: string;
  type: string;
  props?: Record<string, unknown>;
  children?: UINode[];
}

export const UINodeSchema: z.ZodType<UINode> = z.lazy(() =>
  z.object({
    id: z.string(),
    type: z.string(),
    props: z.record(z.string(), z.unknown()).optional(),
    children: z.array(UINodeSchema).optional(),
  }),
);

/** Events the stream sends. The UI is built from patches, not from raw JSON text. */
export type StreamEvent =
  | { type: "status"; status: "thinking" | "streaming" | "done" }
  | { type: "text"; value: string }
  | { type: "node"; parentId: string | null; node: Omit<UINode, "children"> };

/* ---------- Props schemas, one per component ---------- */

export const StackProps = z.object({
  gap: z.enum(["sm", "md", "lg"]).default("md"),
});

export const GridProps = z.object({
  columns: z.number().int().min(1).max(4).default(3),
});

export const StatProps = z.object({
  label: z.string(),
  value: z.string(),
  detail: z.string().optional(),
  tone: z.enum(["default", "accent", "warning"]).default("default"),
});

export const BarsProps = z.object({
  title: z.string(),
  unit: z.enum(["percent", "usd"]),
  data: z.array(z.object({ label: z.string(), value: z.number() })).min(1),
  highlight: z.string().optional(),
});

export const TimelineProps = z.object({
  title: z.string(),
  items: z
    .array(z.object({ label: z.string(), date: z.string(), detail: z.string().optional() }))
    .min(1),
});

export const CalloutProps = z.object({
  tone: z.enum(["info", "success", "warning"]).default("info"),
  title: z.string(),
  body: z.string(),
});

export const AccountsProps = z.object({
  title: z.string(),
  rows: z.array(
    z.object({
      name: z.string(),
      type: z.string(),
      balance: z.number(),
      apr: z.number(),
    }),
  ),
});
