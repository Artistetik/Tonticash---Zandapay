import { useState, useEffect, useCallback } from "react";

type Theme = "light" | "dark";

export const useTheme = () => {
  const [theme, setTheme] = useState<Theme>(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("zandapay_theme") as Theme | null;
      if (stored) return stored;
      return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    return "dark";
  });

  const [isTransitioning, setIsTransitioning] = useState(false);
  const [rippleOrigin, setRippleOrigin] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
      root.classList.remove("light");
    } else {
      root.classList.add("light");
      root.classList.remove("dark");
    }
    localStorage.setItem("zandapay_theme", theme);
  }, [theme]);

  const toggleTheme = useCallback((e?: React.MouseEvent) => {
    if (e) {
      const rect = (e.target as HTMLElement).getBoundingClientRect();
      setRippleOrigin({
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      });
    } else {
      setRippleOrigin({
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
      });
    }

    setIsTransitioning(true);
    
    // Delay theme change slightly to allow ripple to start
    setTimeout(() => {
      setTheme((prev) => (prev === "dark" ? "light" : "dark"));
    }, 50);

    // End transition after animation completes
    setTimeout(() => {
      setIsTransitioning(false);
    }, 600);
  }, []);

  return {
    theme,
    toggleTheme,
    isTransitioning,
    rippleOrigin,
    isDark: theme === "dark",
  };
};
