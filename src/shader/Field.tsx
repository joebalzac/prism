import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { fragmentShader, vertexShader } from "./field.glsl";

export type FieldState = "idle" | "thinking" | "done";

interface Props {
  state: FieldState;
  color: string; // hex, from the theme engine
  background: string; // hex, from the theme engine
  /** Cap on pixel density. 1.5 by default; raise it for still renders like covers. */
  maxDpr?: number;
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
function Surface({ state, color, background, reduced }: Props & { reduced: boolean }) {
  const material = useRef<THREE.ShaderMaterial>(null!);
  const { size, gl, invalidate } = useThree();
  const pointer = useRef({ x: 0.5, y: 0.6, target: 0, strength: 0 });

  const uniforms = useMemo(
    () => ({
      uTime: { value: 12 },
      uIntensity: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uBg: { value: new THREE.Color(background) },
      uPointer: { value: new THREE.Vector2(0.5, 0.6) },
      uPointerStrength: { value: 0 },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uPixelRatio: { value: 1 },
    }),
    // Created once; later changes go straight to the uniforms below.
    [],
  );

  // Theme changes: update uniforms, no re-render, no new material.
  useEffect(() => {
    uniforms.uColor.value.set(color);
    uniforms.uBg.value.set(background);
    invalidate();
  }, [color, background, uniforms, invalidate]);

  useEffect(() => {
    uniforms.uResolution.value.set(size.width, size.height);
    uniforms.uPixelRatio.value = gl.getPixelRatio();
    invalidate();
  }, [size, gl, uniforms, invalidate]);

  // The canvas sits behind the content, so listen on the window.
  useEffect(() => {
    if (reduced) return;
    const el = gl.domElement;
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      pointer.current.x = (e.clientX - r.left) / r.width;
      pointer.current.y = 1 - (e.clientY - r.top) / r.height;
      pointer.current.target = e.clientY < r.bottom ? 1 : 0;
    };
    const onLeave = () => (pointer.current.target = 0);
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, [gl, reduced]);

  useFrame((_, delta) => {
    const u = material.current.uniforms;
    const dt = Math.min(delta, 1 / 20); // avoid jumps after a paused tab
    const target = state === "thinking" ? 1 : state === "done" ? 0.35 : 0;

    u.uTime.value += dt;
    u.uIntensity.value += (target - u.uIntensity.value) * (1 - Math.exp(-dt * 3));

    const p = pointer.current;
    p.strength += (p.target - p.strength) * (1 - Math.exp(-dt * 4));
    u.uPointer.value.lerp({ x: p.x, y: p.y } as THREE.Vector2, 1 - Math.exp(-dt * 6));
    u.uPointerStrength.value = p.strength;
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
