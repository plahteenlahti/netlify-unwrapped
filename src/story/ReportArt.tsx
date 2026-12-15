import { useEffect, useRef, useState } from "react";
import type { mountCurtain } from "../sky/curtain";

export function ReportArt() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof mountCurtain> | null>(null);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [available, setAvailable] = useState(false);
  const [requested, setRequested] = useState(false);

  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setPaused(media.matches);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(canvas.current!);
    media.addEventListener("change", change);
    return () => {
      observer.disconnect();
      media.removeEventListener("change", change);
    };
  }, []);

  useEffect(() => {
    if (visible && !paused) setRequested(true);
    scene.current?.setPlaying(visible && !paused);
  }, [paused, visible, available]);

  useEffect(() => {
    if (!requested) return;
    let closed = false;
    import("../sky/curtain")
      .then(({ mountCurtain }) => {
        if (closed || !canvas.current) return;
        scene.current = mountCurtain(canvas.current, () => setAvailable(true));
      })
      .catch(() => {
        if (!closed) setAvailable(false);
      });
    return () => {
      closed = true;
      scene.current?.dispose();
      scene.current = null;
    };
  }, [requested]);

  return (
    <>
      <canvas className="curtain" ref={canvas} aria-hidden="true" />
      {available && (
        <button className="motion-button" onClick={() => setPaused(!paused)}>
          {paused ? "Play animation" : "Pause animation"}
        </button>
      )}
    </>
  );
}
