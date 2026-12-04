import { useEffect, useRef, useState } from "react";
import type { AiSpriteStyle } from "./useUiTheme.js";
import { MatrixRain } from "./MatrixRain.js";

export type SpriteAction = "idle" | "run" | "wave" | "jump" | "waiting" | "review";
const FRAME_WIDTH = 192;
const FRAME_HEIGHT = 208;
const tracks: Record<SpriteAction, { row: number; durations: number[] }> = {
  idle: { row: 0, durations: [1680, 660, 660, 840, 840, 1920] },
  run: { row: 1, durations: [100, 100, 100, 100, 100, 100, 100, 180] },
  wave: { row: 3, durations: [120, 120, 120, 220] },
  jump: { row: 4, durations: [120, 120, 120, 120, 240] },
  waiting: { row: 6, durations: [120, 120, 120, 120, 120, 200] },
  review: { row: 8, durations: [120, 120, 120, 120, 120, 200] },
};
const sources: Record<AiSpriteStyle, string> = {
  fireball: new URL("./pets/fireball-spritesheet-v4.webp", document.baseURI).href,
  "null-signal": new URL("./pets/null-signal-spritesheet-v4.webp", document.baseURI).href,
  bsod: new URL("./pets/bsod-spritesheet-v4.webp", document.baseURI).href,
};
const images = new Map<AiSpriteStyle, HTMLImageElement>();
const coloredFrames = new Map<string, HTMLCanvasElement>();
function getImage(style: AiSpriteStyle) {
  let image = images.get(style);
  if (!image) {
    image = new Image();
    image.src = sources[style];
    images.set(style, image);
  }
  return image;
}
function frameAt(durations: number[], elapsed: number) {
  let remaining = elapsed % durations.reduce((total, duration) => total + duration, 0);
  for (let index = 0; index < durations.length; index++) {
    if (remaining < durations[index]) return index;
    remaining -= durations[index];
  }
  return 0;
}

function coloredFrame(image: HTMLImageElement, row: number, column: number) {
  const key = `${row}:${column}`;
  const cached = coloredFrames.get(key);
  if (cached) return cached;
  const frame = document.createElement("canvas");
  frame.width = FRAME_WIDTH;
  frame.height = FRAME_HEIGHT;
  const context = frame.getContext("2d", { willReadFrequently: true });
  if (!context) return image;
  context.drawImage(image, column * FRAME_WIDTH, row * FRAME_HEIGHT, FRAME_WIDTH, FRAME_HEIGHT, 0, 0, FRAME_WIDTH, FRAME_HEIGHT);
  const pixels = context.getImageData(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
  const data = pixels.data;
  const tint = [109, 181, 151];
  const outline = [28, 64, 55];
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    // Keep the red display and bright accents; lift the near-black casing and outlines.
    if (r > 90 && r > g * 1.35 && r > b * 1.2) continue;
    const luminance = (r * 0.299 + g * 0.587 + b * 0.114);
    if (luminance >= 100) continue;
    const amount = Math.max(0, Math.min(1, luminance / 42));
    for (let channel = 0; channel < 3; channel++) {
      data[i + channel] = Math.round(outline[channel] + (tint[channel] - outline[channel]) * amount);
    }
  }
  context.putImageData(pixels, 0, 0);
  coloredFrames.set(key, frame);
  return frame;
}

/** Codex pet frames bundled for offline use in Electron. */
export function AiSprite({ style, busy = false, unread = false, preview = false, reduced = false, hovered = false, action }: {
  style: AiSpriteStyle;
  busy?: boolean;
  unread?: boolean;
  preview?: boolean;
  reduced?: boolean;
  hovered?: boolean;
  action?: SpriteAction;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [previewHovered, setPreviewHovered] = useState(false);
  const [systemReduced, setSystemReduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [elapsed, setElapsed] = useState(0);
  const [loaded, setLoaded] = useState(0);
  const started = useRef(performance.now());
  const interactionStarted = useRef(performance.now());
  const interacting = hovered || previewHovered;
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setSystemReduced(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  useEffect(() => {
    const image = getImage(style);
    const onLoad = () => setLoaded((value) => value + 1);
    if (image.complete && image.naturalWidth) onLoad();
    else image.addEventListener("load", onLoad);
    return () => image.removeEventListener("load", onLoad);
  }, [style]);
  useEffect(() => {
    started.current = performance.now();
    setElapsed(0);
  }, [action, style]);
  useEffect(() => { interactionStarted.current = performance.now(); }, [interacting]);
  useEffect(() => {
    if (reduced || systemReduced) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setElapsed(performance.now() - started.current);
    }, 32);
    return () => window.clearInterval(timer);
  }, [reduced, systemReduced]);
  const still = reduced || systemReduced;
  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const image = getImage(style);
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (!image.complete || !image.naturalWidth) return;
    const auto: SpriteAction = busy ? "run" : unread ? "wave" : (["idle", "run", "wave", "jump", "waiting", "review"] as SpriteAction[])[Math.floor(elapsed / 4800) % 6];
    const selected = action ?? (interacting ? "wave" : auto);
    const track = tracks[selected];
    const time = still ? 0 : interacting && !action ? performance.now() - interactionStarted.current : action ? elapsed : elapsed % 4800;
    const column = still ? 0 : frameAt(track.durations, time);
    // BSOD's wave track is drawn 10 source pixels left of its idle track.
    // Align the character inside the unchanged canvas; leave the waving arm intact.
    const offsetX = style === "bsod" && selected === "wave" ? 10 : 0;
    context.imageSmoothingEnabled = false;
    if (style === "null-signal") {
      context.drawImage(coloredFrame(image, track.row, column), offsetX, 0, canvas.width, canvas.height);
    } else {
      context.drawImage(image, column * FRAME_WIDTH, track.row * FRAME_HEIGHT, FRAME_WIDTH, FRAME_HEIGHT, offsetX, 0, canvas.width, canvas.height);
    }
  }, [style, action, elapsed, interacting, busy, unread, still, loaded]);
  const showRain = !still && (interacting || action === "wave");
  return <span className={`pixel-mecha pixel-mecha-${style}${showRain ? " is-waving" : ""}`} aria-hidden="true"
    onMouseEnter={preview ? () => setPreviewHovered(true) : undefined}
    onMouseLeave={preview ? () => setPreviewHovered(false) : undefined}>
    {showRain ? <MatrixRain /> : null}
    <canvas ref={canvasRef} width={FRAME_WIDTH} height={FRAME_HEIGHT} />
  </span>;
}
