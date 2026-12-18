import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { glowPalette } from "../theme/engine";
import { fragmentShader, vertexShader } from "./field.glsl";

export type FieldState = "idle" | "thinking" | "done";

interface Props {
  state: FieldState;
  color: string; // hex, from the theme engine
  background: string; // hex, from the theme engine
  /** Cap on pixel density. 1.5 by default; raise it for still renders like covers. */
  maxDpr?: number;
  /** For still renders: hold one pulse at this age, in seconds, and stop the clock. */
  freezePulseAt?: number;
}

const usePrefersReducedMotion = () => {
  const [reduced, setReduced] = useState(
    () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
  );
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
};

function supportsWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return !!(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * React owns state; the shader reads it through uniforms. Changing a uniform
 * never re-renders React, so the animation costs nothing on the React side.
 */
function Surface({ state, color, background, reduced, freezePulseAt }: Props & { reduced: boolean }) {
  const frozen = freezePulseAt !== undefined;
  const material = useRef<THREE.ShaderMaterial>(null!);
  const { size, gl, invalidate } = useThree();
  const pointer = useRef({ x: 0.5, y: 0.6, target: 0, strength: 0, speed: 0, lastX: 0.5, lastY: 0.6, lastT: 0 });
  // Planet rotation: a steady turn plus momentum the pointer adds by moving across it.
  const spin = useRef({ angle: 0, velocity: 0 });
  // Three pulse slots, reused round-robin. The first pulse comes soon after load.
  const pulses = useRef({ next: 0.5, slot: 0 });

  const firePulse = (strength: number) => {
    const u = material.current?.uniforms;
    if (!u) return;
    const i = pulses.current.slot;
    pulses.current.slot = (i + 1) % 3;
    u.uPulseAge.value.setComponent(i, 0);
    u.uPulseStrength.value.setComponent(i, strength);
    // Every pulse gets its own shape.
    u.uPulseSeed.value.setComponent(i, Math.random() * 100);
  };

  const uniforms = useMemo(
    () => ({
      uTime: { value: 12 },
      uIntensity: { value: 0 },
      uColor: { value: new THREE.Color(glowPalette(color).a) },
      uColorB: { value: new THREE.Color(glowPalette(color).b) },
      uColorC: { value: new THREE.Color(glowPalette(color).c) },
      uBg: { value: new THREE.Color(background) },
      uPointer: { value: new THREE.Vector2(0.5, 0.6) },
      uPointerStrength: { value: 0 },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uPixelRatio: { value: 1 },
      // Reduced motion gets one pulse frozen mid-sweep, so the sphere still shows.
      uPulseAge: { value: new THREE.Vector3(frozen ? freezePulseAt : reduced ? 1.4 : 99, 99, 99) },
      uPulseStrength: { value: new THREE.Vector3(frozen || reduced ? 1 : 0, 0, 0) },
      uPulseSeed: { value: new THREE.Vector3(4.2, 11.7, 23.9) },
      uSpin: { value: 0 },
      uPointerSpeed: { value: 0 },
    }),
    // Created once; later changes go straight to the uniforms below.
    [],
  );

  // Theme changes: update uniforms, no re-render, no new material.
  useEffect(() => {
    // The shader draws light, so it gets the vivid glow palette, not surface tokens.
    const glow = glowPalette(color);
    uniforms.uColor.value.set(glow.a);
    uniforms.uColorB.value.set(glow.b);
    uniforms.uColorC.value.set(glow.c);
    uniforms.uBg.value.set(background);
    invalidate();
  }, [color, background, uniforms, invalidate]);

  useEffect(() => {
    uniforms.uResolution.value.set(size.width, size.height);
    uniforms.uPixelRatio.value = gl.getPixelRatio();
    invalidate();
  }, [size, gl, uniforms, invalidate]);

  // An answer landing sends one strong pulse, then the rhythm starts over.
  const prevState = useRef(state);
  useEffect(() => {
    if (!reduced && state === "done" && prevState.current !== "done") {
      firePulse(1.3);
      pulses.current.next = 3.2;
    }
    prevState.current = state;
  }, [state, reduced]);

  // The canvas sits behind the content, so listen on the window.
  useEffect(() => {
    if (reduced) return;
    const el = gl.domElement;
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const p = pointer.current;
      const x = (e.clientX - r.left) / r.width;
      const y = 1 - (e.clientY - r.top) / r.height;
      const now = e.timeStamp;
      const dt = Math.max((now - p.lastT) / 1000, 1 / 240);
      const dx = x - p.lastX;
      const dy = y - p.lastY;
      if (now - p.lastT < 100) {
        // Speed in canvas widths per second, squashed to 0..1 for the shader.
        p.speed = Math.max(p.speed, Math.min(1, Math.hypot(dx, dy) / dt / 2.5));
        // Moving across the planet spins it, like rolling a globe under your hand.
        // Same geometry as the shader: planet center and radius in canvas-height units.
        const aspect = r.width / r.height;
        const R = Math.min(0.66, 0.12 + aspect * 0.42);
        const px = (x - 0.5) * aspect;
        const py = y - 0.5 + 0.5 + R * 0.1;
        if (Math.hypot(px, py) < R * 1.08) {
          spin.current.velocity += ((dx * aspect) / R) * 1.6;
          spin.current.velocity = Math.max(-4, Math.min(4, spin.current.velocity));
        }
      }
      p.x = x;
      p.y = y;
      p.lastX = x;
      p.lastY = y;
      p.lastT = now;
      p.target = e.clientY < r.bottom ? 1 : 0;
    };
    const onLeave = () => (pointer.current.target = 0);
    // A click on the hero's background sends a pulse. Clicks on controls don't.
    const onDown = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      if (e.clientY > r.bottom) return;
      if ((e.target as Element | null)?.closest("a, button, input, label, select, textarea")) return;
      firePulse(1);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, [gl, reduced]);

  useFrame((_, delta) => {
    const u = material.current.uniforms;
    // A frozen still holds a fixed moment so every render matches.
    const dt = frozen ? 0 : Math.min(delta, 1 / 20); // avoid jumps after a paused tab
    const target = state === "thinking" ? 1 : state === "done" ? 0.35 : 0;

    u.uTime.value += dt;

    u.uIntensity.value += (target - u.uIntensity.value) * (1 - Math.exp(-dt * 3));

    const p = pointer.current;
    p.strength += (p.target - p.strength) * (1 - Math.exp(-dt * 4));
    u.uPointer.value.lerp({ x: p.x, y: p.y } as THREE.Vector2, 1 - Math.exp(-dt * 6));
    u.uPointerStrength.value = p.strength;
    p.speed *= Math.exp(-dt * 3);
    u.uPointerSpeed.value = p.speed;

    // Steady turn, plus flung momentum that eases off like friction.
    const s = spin.current;
    s.angle += dt * (0.035 + 0.03 * u.uIntensity.value) + s.velocity * dt;
    s.velocity *= Math.exp(-dt * 1.4);
    u.uSpin.value = s.angle;

    // Pulses age every frame; a new one starts on a rhythm that quickens while thinking.
    if (reduced || frozen) return;
    u.uPulseAge.value.addScalar(dt);
    pulses.current.next -= dt;
    if (pulses.current.next <= 0) {
      const thinking = state === "thinking";
      firePulse(thinking ? 0.8 : 1);
      pulses.current.next = thinking ? 1.8 : 4.5;
    }
  });

  return (
    <mesh frustumCulled={false}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        depthWrite={false}
        depthTest={false}
      />
    </mesh>
  );
}

export default function Field(props: Props) {
  const wrapper = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  const reduced = usePrefersReducedMotion();
  const [webgl] = useState(supportsWebGL);

  // Stop rendering entirely when the hero is scrolled out of view.
  useEffect(() => {
    const el = wrapper.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  if (!webgl) {
    return <div className="field field-fallback" aria-hidden />;
  }

  // Reduced motion: draw a still frame only when something changes.
  const frameloop = reduced ? "demand" : visible ? "always" : "never";

  return (
    <div ref={wrapper} className="field" aria-hidden>
      <Canvas
        frameloop={frameloop}
        dpr={[1, props.maxDpr ?? 1.5]} // cap pixel density: sharp enough, half the GPU work of 3x screens
        gl={{ antialias: false, alpha: false, powerPreference: "high-performance" }}
        style={{ pointerEvents: "none" }}
      >
        <Surface {...props} reduced={reduced} />
      </Canvas>
    </div>
  );
}
