import { useCallback, useEffect, useReducer, useRef } from "react";
import { streamAnswer } from "./agent";
import type { StreamEvent, UINode } from "./schema";

export type Status = "idle" | "thinking" | "streaming" | "done" | "error";

interface State {
  status: Status;
  prompt: string;
  text: string;
  nodes: Record<string, Omit<UINode, "children">>;
  childIds: Record<string, string[]>;
  rootId: string | null;
}

const initial: State = { status: "idle", prompt: "", text: "", nodes: {}, childIds: {}, rootId: null };

type Action = { type: "start"; prompt: string } | { type: "event"; event: StreamEvent } | { type: "error" };

/** Adapter: turns stream events into flat UI state. Components never see events. */
function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "start":
      return { ...initial, status: "thinking", prompt: action.prompt };
    case "error":
      return { ...state, status: "error" };
    case "event": {
      const e = action.event;
      if (e.type === "status") return { ...state, status: e.status };
      if (e.type === "text") return { ...state, text: state.text + e.value };
      const key = e.parentId ?? "root";
      return {
        ...state,
        nodes: { ...state.nodes, [e.node.id]: e.node },
        childIds: { ...state.childIds, [key]: [...(state.childIds[key] ?? []), e.node.id] },
        rootId: state.rootId ?? (e.parentId === null ? e.node.id : null),
      };
    }
  }
}

/** Rebuild the nested tree from flat state. This is also what the JSON view shows. */
function toTree(state: State, id: string): UINode {
  const node = state.nodes[id];
  const kids = state.childIds[id];
  return kids ? { ...node, children: kids.map((k) => toTree(state, k)) } : { ...node };
}

export function useGenerativeUI() {
  const [state, dispatch] = useReducer(reducer, initial);
  const controller = useRef<AbortController | null>(null);

  const run = useCallback(async (prompt: string) => {
    controller.current?.abort(); // a new question cancels the old stream
    const c = new AbortController();
    controller.current = c;
    dispatch({ type: "start", prompt });
    try {
      for await (const event of streamAnswer(prompt, c.signal)) {
        dispatch({ type: "event", event });
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") dispatch({ type: "error" });
    }
  }, []);

  useEffect(() => () => controller.current?.abort(), []);

  const tree = state.rootId ? toTree(state, state.rootId) : null;
  return { ...state, tree, run };
}
