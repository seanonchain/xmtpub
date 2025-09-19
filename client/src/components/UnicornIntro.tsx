import { useCallback, useEffect, useMemo, useState } from "react";
import UnicornScene from "unicornstudio-react";

const FADE_DURATION_MS = 250;

export default function UnicornIntro() {
  const [isFading, setIsFading] = useState(false);
  const [isHidden, setIsHidden] = useState(false);

  useEffect(() => {
    if (!isFading) {
      return;
    }

    const timeout = window.setTimeout(() => {
      setIsHidden(true);
    }, FADE_DURATION_MS);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [isFading]);

  const handleClick = useCallback(() => {
    if (isFading) {
      return;
    }

    setIsFading(true);
  }, [isFading]);

  const containerClasses = useMemo(
    () =>
      [
        "fixed inset-0 z-[100] flex items-center justify-center bg-background",
        isFading ? "pointer-events-none" : "cursor-pointer",
      ].join(" "),
    [isFading],
  );

  const sceneWrapperClasses = useMemo(
    () =>
      [
        "relative h-screen w-screen transition-opacity ease-in-out",
        isFading ? "opacity-0" : "opacity-100",
      ].join(" "),
    [isFading],
  );

  if (isHidden) {
    return null;
  }

  return (
    <div className={containerClasses} onClick={handleClick}>
      <div
        className={sceneWrapperClasses}
        style={{
          transitionDuration: `${FADE_DURATION_MS}ms`,
        }}
      >
        <UnicornScene
          projectId="QVso7YBhxbrs4D7m5Mol"
          width="100%"
          height="100%"
          scale={1}
          dpi={1.5}
          fps={60}
          altText="Interactive 3D scene"
          ariaLabel="Animated background scene"
          className="h-full w-full"
          lazyLoad
          production
        />
      </div>
    </div>
  );
}
