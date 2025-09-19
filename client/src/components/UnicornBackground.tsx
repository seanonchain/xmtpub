import UnicornScene from "unicornstudio-react";

export function UnicornBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 select-none overflow-hidden">
      <UnicornScene
        projectId="eyffTBUGc4Dh5XDWeJIg"
        width="100%"
        height="100%"
        scale={1}
        dpi={1.5}
        fps={60}
        production
        lazyLoad
        ariaLabel="Animated background scene"
      />
    </div>
  );
}
