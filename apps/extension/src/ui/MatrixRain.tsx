import { useEffect, useRef } from "react";

type Column = { head: number; speed: number; length: number; opacity: number; glyphs: number[] };

/** Small, self-contained binary rain for the pixel sprite. */
export function MatrixRain() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const cell = canvas.closest(".settings-ai-sprite-option") ? 7 : 8;
    const stage = canvas.closest(".settings-ai-sprite-stage");
    const stageColor = stage ? getComputedStyle(stage).backgroundColor : "";
    const channels = stageColor.match(/[\d.]+/g)?.slice(0, 3).map(Number);
    // color-mix() computes to color(srgb ...) in Chromium, while older themes may return rgb(...).
    const lightPreview = Boolean(channels && channels.reduce((sum, channel) => sum + channel, 0) >
      (stageColor.startsWith("color(srgb") ? 1.9 : 480));
    const columns: Column[] = [];
    let width = 0;
    let height = 0;
    let frame = 0;
    let lastFrame = 0;
    const randomColumn = (start: boolean): Column => {
      const length = 4 + Math.floor(Math.random() * 8);
      return {
        // Stagger the streams, including some that have not entered the frame yet.
        head: start ? Math.random() * (height / cell + length) - 2 : -1 - Math.random() * 5,
        speed: 12 + Math.random() * 12,
        length,
        opacity: .42 + Math.random() * .58,
        glyphs: Array.from({ length }, () => Math.round(Math.random())),
      };
    };
    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      width = bounds.width;
      height = bounds.height;
      if (!width || !height) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      columns.length = 0;
      for (let x = 0; x < Math.ceil(width / cell); x++) columns.push(randomColumn(true));
    };
    let visible = true;
    const intersection = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    intersection.observe(canvas);
    const paint = (time: number) => {
      frame = window.requestAnimationFrame(paint);
      if (!visible || document.hidden || time - lastFrame < 33) return;
      const elapsed = lastFrame ? Math.min(time - lastFrame, 100) / 1000 : 0;
      lastFrame = time;
      context.clearRect(0, 0, width, height);
      context.font = `600 ${cell}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      columns.forEach((column, index) => {
        column.head += column.speed * elapsed;
        if (column.head - column.length > height / cell + 2) columns[index] = randomColumn(false);
        if (Math.random() < .55) column.glyphs[Math.floor(Math.random() * column.length)] = Math.round(Math.random());
        for (let tail = column.length - 1; tail >= 0; tail--) {
          const y = (column.head - tail) * cell;
          if (y < -cell || y > height + cell) continue;
          const fade = 1 - tail / column.length;
          context.fillStyle = lightPreview
            ? tail === 0
              ? `rgba(15,91,49,${column.opacity.toFixed(2)})`
              : `rgba(29,119,61,${(fade * fade * column.opacity * .8).toFixed(2)})`
            : tail === 0
              ? `rgba(222,255,228,${column.opacity.toFixed(2)})`
              : `rgba(25,${Math.round(150 + 90 * fade)},${Math.round(50 + 45 * fade)},${(fade * fade * column.opacity * .9).toFixed(2)})`;
          context.shadowColor = lightPreview ? "transparent" : tail === 0 ? "#aaffb2" : "#20e85a";
          context.shadowBlur = lightPreview ? 0 : tail === 0 ? 5 : 1;
          context.fillText(String(column.glyphs[tail]), (index + .5) * cell, y);
        }
      });
      context.shadowBlur = 0;
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    frame = window.requestAnimationFrame(paint);
    return () => { window.cancelAnimationFrame(frame); observer.disconnect(); intersection.disconnect(); };
  }, []);

  return <canvas ref={canvasRef} className="pixel-mecha-matrix" aria-hidden="true" />;
}
