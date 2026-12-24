import { useEffect, useRef } from "react";
import type { createTabby } from "./tabby-renderer";

function mountCat(canvas: HTMLCanvasElement) {
  const hero = canvas.closest("section")!;
  const image = canvas.parentElement!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const abort = new AbortController();
  const { signal } = abort;
  let renderer: ReturnType<typeof createTabby> | undefined;
  let visible = false,
    frame = 0,
    last = 0,
    time = 0,
    nextBlink = 2;
  let x = 0,
    y = 0,
    aimX = 0,
    aimY = 0,
    pet = 0,
    petUntil = 0;
  const clamp = (n: number) => Math.max(-1, Math.min(1, n));

  function move(event: PointerEvent) {
    if (!renderer || !visible) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dx = (event.clientX - rect.left) / rect.width - 0.553;
    const dy = (event.clientY - rect.top) / rect.height - 0.395;
    aimX = clamp(dx * 3);
    aimY = clamp(-dy * 3);
    if (Math.hypot(dx * 5.1, dy * 3.4) < 0.87) petUntil = time + 0.85;
  }
  function reset() {
    aimX = aimY = 0;
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = last = 0;
  }
  function fallback() {
    stop();
    image.classList.remove("has-tabby");
    renderer?.dispose();
    renderer = undefined;
  }
  function tick(now: number) {
    frame = 0;
    if (!renderer || !visible || document.hidden) return;
    if (last && now - last < 32) {
      frame = requestAnimationFrame(tick);
      return;
    }
    const dt = last ? Math.min(0.08, (now - last) / 1000) : 1 / 30;
    last = now;
    time += dt;
    x += (aimX - x) * (1 - Math.exp(-6 * dt));
    y += (aimY - y) * (1 - Math.exp(-6 * dt));
    pet += ((time < petUntil ? 1 : 0) - pet) * (1 - Math.exp(-9 * dt));
    if (time > nextBlink + 0.13) nextBlink = time + 2.1 + Math.random() * 3.8;
    const blink = Math.max(pet, Math.max(0, 1 - Math.abs(time - nextBlink) / 0.115));
    try {
      renderer.draw(time, x, y, blink, pet);
      if (!image.classList.contains("has-tabby")) image.classList.add("has-tabby");
      frame = requestAnimationFrame(tick);
    } catch {
      fallback();
    }
  }
  function sync() {
    stop();
    if (reduced.matches) {
      fallback();
      return;
    }
    if (visible && !document.hidden && renderer) frame = requestAnimationFrame(tick);
    else if (visible && !document.hidden) void load();
  }
  let loading = false;
  async function load() {
    if (loading) return;
    loading = true;
    try {
      const gl = canvas.getContext("webgl2", {
        alpha: true,
        antialias: true,
        powerPreference: "low-power",
      });
      if (!gl || gl.isContextLost()) return;
      const [module, response] = await Promise.all([
        import("./tabby-renderer"),
        fetch("/models/tabby.glb", { signal }),
      ]);
      if (!response.ok) return;
      const bytes = await response.arrayBuffer();
      if (signal.aborted || reduced.matches || gl.isContextLost()) return;
      renderer = module.createTabby(gl, bytes);
      sync();
    } catch {
      fallback();
    } finally {
      loading = false;
    }
  }
  const resize = new ResizeObserver(() => {
    const width = Math.min(1200, Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2)));
    if (width > 0 && canvas.width !== width) {
      canvas.width = width;
      canvas.height = Math.round(width / 1.5);
    }
  });
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  observer.observe(canvas);
  resize.observe(canvas);
  document.addEventListener("visibilitychange", sync, { signal });
  reduced.addEventListener("change", sync, { signal });
  canvas.addEventListener(
    "webglcontextlost",
    (event) => {
      event.preventDefault();
      fallback();
    },
    { signal },
  );
  canvas.addEventListener("webglcontextrestored", sync, { signal });
  hero.addEventListener("pointermove", move, { signal });
  hero.addEventListener("pointerdown", move, { signal });
  hero.addEventListener("pointerleave", reset, { signal });
  hero.addEventListener("pointercancel", reset, { signal });
  return () => {
    abort.abort();
    observer.disconnect();
    resize.disconnect();
    fallback();
  };
}

export function HeroCat() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (
      ref.current &&
      typeof IntersectionObserver !== "undefined" &&
      typeof ResizeObserver !== "undefined"
    )
      return mountCat(ref.current);
  }, []);
  return <canvas className="hero-cat" ref={ref} width={900} height={600} aria-hidden="true" />;
}
