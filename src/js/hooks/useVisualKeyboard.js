import { useEffect, useState } from "react";

/** The keyboard can keep occluding the page after the input has blurred. */
export const useVisualKeyboard = () => {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return undefined;
    const update = () => {
      // Ignore pinch zoom: its reduced viewport does not indicate a keyboard.
      setVisible(
        (viewport.scale ?? 1) === 1 && viewport.height < window.innerHeight - 80
      );
    };
    update();
    viewport.addEventListener("resize", update);
    window.addEventListener("resize", update);
    return () => {
      viewport.removeEventListener("resize", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  return visible;
};
