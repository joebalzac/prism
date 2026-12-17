# Prism

**Interfaces that assemble themselves.** A generative UI kit: JSON in, on-brand components out, themed from a single color and rendered over a live shader.

Ask a question about a set of sandbox debt accounts. The answer streams in as JSON, and the UI builds itself from approved components. Change the brand color and everything follows: the components, the charts, the contrast checks and the shader.

![Prism: generative UI over a live shader field](docs/cover.jpg)

<!-- Add a 20-second screen recording here: pick a prompt, then switch brand colors. -->

## What's inside

| System | What it does | Where |
| --- | --- | --- |
| Generative UI | Streams UI as JSON patches and renders them through a validated component registry | `src/genui/` |
| Theme engine | Turns one brand color into an OKLCH scale and semantic tokens, with WCAG contrast enforced | `src/theme/engine.ts` |
| Shader field | A topographic GLSL field driven by app state, pointer and theme through uniforms | `src/shader/` |

The three systems share one contract: design tokens. The theme engine writes CSS variables. The components read them, and the shader reads the same values as uniforms.

## Run it

```bash
npm install
npm run dev
```

`npm run build` type-checks and builds a static site to `dist/`, ready for any static host.

The cover image is rendered from the real components and shader: run `npm run dev`, open `/cover.html`, and screenshot at 1600×1000.

## Decisions

### Generative UI: stream patches, not characters

A model could stream raw JSON text, and the client could parse it as it arrives. Prism streams **patches** instead: each event adds one complete node under a known parent.

```ts
type StreamEvent =
  | { type: "status"; status: "thinking" | "streaming" | "done" }
  | { type: "text"; value: string }
  | { type: "node"; parentId: string | null; node: UINode };
```

Every event is valid on its own, so there's no half-parsed JSON. Layout stays stable as nodes arrive, and each node animates in as it lands.

### Generative UI: the registry is the design system's boundary

The model decides *which* components to use. The registry decides *how they look*.

```tsx
export const registry = {
  stat:  entry({ schema: StatProps,  component: Stat }),
  bars:  entry({ schema: BarsProps,  component: Bars }),
  // ...
};
```

- Every node's props are validated with Zod before rendering.
- An unknown type renders a visible fallback instead of crashing. The "Show me all my accounts" prompt includes an unregistered `sparkline` node on purpose, to demonstrate this.
- JSON is data, not code. Nothing a model sends gets executed.

### Generative UI: the mock agent is the same contract as a real one

`src/genui/agent.ts` streams answers with realistic timing. A real model returning the same events would need no UI changes. A mock like this lets design and motion work start before the AI backend exists.

Components never see stream events. `useGenerativeUI` reduces events into flat state (an adapter), and the renderer reads a tree. Starting a new question cancels the previous stream with an `AbortController`.

### Theme engine: OKLCH, and only lightness moves

In HSL, equal lightness values don't look equally light: yellow at 50% looks far brighter than blue at 50%. OKLCH is perceptually uniform, so a scale built on fixed lightness steps looks evenly spaced for any hue.

- Chroma tapers toward the ends of the scale, so light steps don't turn neon and dark steps don't turn muddy.
- Out-of-gamut colors are clamped by reducing chroma, never by shifting hue.
- Contrast is enforced by nudging lightness until each pairing passes WCAG: 4.5:1 for text, 3:1 for UI. A dark navy brand gets lightened to stay visible on a dark background, and the UI flags it as adjusted.
- Neutrals are tinted with the brand hue at very low chroma, so the whole interface feels related to the brand.

This is how an embedded product could match a partner's brand automatically: the partner supplies one color, and accessibility can't be broken.

### Shader: state flows in as uniforms

React owns state; the shader reads it. Theme color, background, pointer position and "thinking" intensity are uniforms, updated in `useFrame` or effects. They never cause a React re-render.

The field is contour lines of domain-warped simplex noise. Contours read as precise and technical, like a map or a chart, rather than as decoration. Lines are anti-aliased with `fwidth`, so they stay about one pixel wide at any resolution.

**Why run it in the browser instead of as a video?** It responds to the cursor and to app state, follows the theme live, stays sharp at any size and has no visible loop. The costs are handled directly:

- Device pixel ratio is capped at 1.5.
- Rendering stops when the hero scrolls out of view.
- Three.js is lazy-loaded, so text paints before the 3D bundle arrives.
- With reduced motion turned on, it draws a still frame only when something changes.
- Without WebGL, a CSS gradient takes its place.

### Motion tooling

| Tool | Where it fits | In Prism |
| --- | --- | --- |
| Motion | Product UI transitions: nodes entering, bars growing, tabs | Used |
| Custom GLSL | Brand-defining visuals driven by live state and theme | Used |
| Rive | Designer-owned interactive animations with state machines | Next |
| Lottie | Exported After Effects playback | Skipped |

The rule: if a designer owns the asset, use Rive (or Lottie for simple playback). If it's UI state, use Motion. If it's the brand or it's driven by data, write it. Lottie was skipped because it can't follow theme tokens or live data, which is the point of this project.

## Accessibility

- Every color pairing is checked and shown live in the contrast table.
- `prefers-reduced-motion` is respected by CSS, Motion (`reducedMotion="user"`) and the shader.
- Charts carry a text summary for screen readers, and color is never the only signal.
- The output region is `aria-live`, so streamed answers are announced.
- Keyboard focus is always visible.

## Structure

```
src/
  genui/
    schema.ts           Node shape, stream events, Zod props schemas
    registry.tsx        The only components generated UI may use
    Renderer.tsx        Recursive, validated rendering with fallbacks
    agent.ts            Mock agent with the same contract as a real model
    useGenerativeUI.ts  Events to state (the adapter), cancellation
    components.tsx      Stat, Bars, Timeline, Callout, Accounts
  theme/
    engine.ts           OKLCH scales, contrast enforcement, tokens
  shader/
    Field.tsx           React Three Fiber surface, uniforms, performance guards
    field.glsl.ts       The topographic fragment shader
  data/
    accounts.ts         Sandbox accounts and payoff simulation
```

## Roadmap

- Parse partial JSON from a real model stream into the same patch events
- A Rive "account linked" moment with idle, connecting and linked states
- Export a theme as a CSS file or design-token JSON
- Light theme from the same engine

## Credits

- 3D simplex noise by Ian McEwan, Ashima Arts (MIT)
- Built with React, React Three Fiber, Three.js, Motion, Zod and Culori

All data is made up.

## License

MIT
