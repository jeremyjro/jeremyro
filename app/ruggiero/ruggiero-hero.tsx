"use client";

import { useEffect, useRef } from "react";
import { mountRuggiero, type RuggieroHandle } from "./renderer";
import styles from "./ruggiero.module.css";

export default function RuggieroHero() {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;

    const body = document.body;
    const previousBackground = body.style.backgroundColor;
    body.style.backgroundColor = "#ffffff";

    let handle: RuggieroHandle | null = null;
    let cancelled = false;
    const image = new Image();

    const start = () => {
      if (cancelled || handle) return;
      const fontFamily = getComputedStyle(body).fontFamily || "'Space Mono', monospace";
      handle = mountRuggiero(canvas, image, root, { fontFamily });
    };

    image.onload = () => {
      const fontFamily = getComputedStyle(body).fontFamily || "'Space Mono', monospace";
      document.fonts.load("700 64px " + fontFamily).then(start).catch(start);
    };
    image.src = "/ruggiero.webp";

    return () => {
      cancelled = true;
      image.onload = null;
      handle?.destroy();
      handle = null;
      body.style.backgroundColor = previousBackground;
    };
  }, []);

  return (
    <main className={styles.scroll}>
      <div ref={rootRef} className={styles.hero}>
        <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
      </div>
    </main>
  );
}
