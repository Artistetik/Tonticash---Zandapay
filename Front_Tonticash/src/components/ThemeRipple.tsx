import { useTheme } from "@/hooks/useTheme";

export function ThemeRipple() {
  const { isTransitioning, rippleOrigin, theme } = useTheme();

  if (!isTransitioning) return null;

  return (
    <div
      className="fixed inset-0 pointer-events-none z-[9999]"
      style={{
        background: theme === "dark" 
          ? "radial-gradient(circle at var(--x) var(--y), hsl(220 26% 8%) 0%, transparent 70%)"
          : "radial-gradient(circle at var(--x) var(--y), hsl(0 0% 100%) 0%, transparent 70%)",
        ["--x" as string]: `${rippleOrigin.x}px`,
        ["--y" as string]: `${rippleOrigin.y}px`,
        animation: "theme-ripple 0.6s ease-out forwards",
      }}
    />
  );
}
