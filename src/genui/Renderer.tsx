import { AnimatePresence, motion } from "motion/react";
import type { ComponentType, ReactNode } from "react";
import { Invalid, Unknown } from "./components";
import { isRegistered, registry } from "./registry";
import type { UINode } from "./schema";

/**
 * Renders a JSON tree with registered components only.
 * Each node is validated on its own, so one bad node never takes down the rest.
 */
export function Renderer({ node }: { node: UINode }) {
  return (
    <motion.div
      className="g-node"
      layout="position"
      initial={{ opacity: 0, y: 8, filter: "blur(4px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
    >
      <RenderNode node={node} />
    </motion.div>
  );
}

function RenderNode({ node }: { node: UINode }) {
  if (!isRegistered(node.type)) return <Unknown type={node.type} />;

  const entry = registry[node.type];
  const parsed = entry.schema.safeParse(node.props ?? {});
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => i.path.join(".") || i.message).join(", ");
    return <Invalid type={node.type} issues={issues} />;
  }

  const Component = entry.component as ComponentType<Record<string, unknown> & { children?: ReactNode }>;
  return (
    <Component {...(parsed.data as Record<string, unknown>)}>
      {entry.container && (
        <AnimatePresence initial>
          {node.children?.map((child) => <Renderer key={child.id} node={child} />)}
        </AnimatePresence>
      )}
    </Component>
  );
}
