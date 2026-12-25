import { useEffect, useState } from "react";

const bounds = () => {
  const visual = window.visualViewport;
  const height = visual?.height ?? window.innerHeight;
  return {
    height,
    top: visual?.offsetTop ?? 0,
    keyboard: (visual?.scale ?? 1) === 1 && height < window.innerHeight - 80,
  };
};

export const useVisualViewport = (enabled = true) => {
  const [viewport, setViewport] = useState(bounds);
  useEffect(() => {
    if (!enabled) return undefined;
    const update = () => setViewport(bounds());
    const visual = window.visualViewport;
    window.addEventListener("resize", update);
    visual?.addEventListener("resize", update);
    visual?.addEventListener("scroll", update);
    update();
    return () => {
      window.removeEventListener("resize", update);
      visual?.removeEventListener("resize", update);
      visual?.removeEventListener("scroll", update);
    };
  }, [enabled]);
  return viewport;
};

/** Keep a dialog inside the visible viewport when a software keyboard opens. */
export const useViewportBounds = () => {
  const viewport = useVisualViewport();
  return {
    "--quick-add-viewport-height": `${viewport.height}px`,
    "--quick-add-viewport-top": `${viewport.top}px`,
  };
};
