import type { ComponentType, ReactNode } from "react";
import type { z } from "zod";
import * as C from "./components";
import * as S from "./schema";

interface Entry<Schema extends z.ZodTypeAny> {
  schema: Schema;
  component: ComponentType<z.infer<Schema> & { children?: ReactNode }>;
  /** Whether this component lays out children. */
  container?: boolean;
}

const entry = <Schema extends z.ZodTypeAny>(e: Entry<Schema>) => e;

/**
 * The only components generated UI may use. Adding one is a schema plus a
 * component: the model can't invent new UI, and the design system stays in
 * control of how everything looks.
 */
export const registry = {
  stack: entry({ schema: S.StackProps, component: C.Stack, container: true }),
  grid: entry({ schema: S.GridProps, component: C.Grid, container: true }),
  stat: entry({ schema: S.StatProps, component: C.Stat }),
  bars: entry({ schema: S.BarsProps, component: C.Bars }),
  timeline: entry({ schema: S.TimelineProps, component: C.Timeline }),
  callout: entry({ schema: S.CalloutProps, component: C.Callout }),
  accounts: entry({ schema: S.AccountsProps, component: C.Accounts }),
} as const;

export type ComponentName = keyof typeof registry;

export const isRegistered = (type: string): type is ComponentName => type in registry;
