// Color themes for Akkhara Editor. Each theme sets CSS variables on <html data-theme="...">.
// `preview` is used for the swatch in the Settings panel.

export interface ThemeInfo {
  id: string;
  label: string;
  preview: { bg: string; panel: string; accent: string; text: string };
}

export const THEMES: ThemeInfo[] = [
  {
    id: "lacquer",
    label: "Lacquer",
    preview: {
      bg: "#171110",
      panel: "#0f0b0a",
      accent: "#d9a93f",
      text: "#f1e6d3",
    },
  },
  {
    id: "newyear2027",
    label: "New Year 2027",
    preview: {
      bg: "#0b1030",
      panel: "#070a22",
      accent: "#ffd166",
      text: "#f4f2ff",
    },
  },
  {
    id: "birthofakkhara",
    label: "1.1.2027 (JAN) (Birth of Akkhara)",
    preview: {
      bg: "#1a0b2e",
      panel: "#120822",
      accent: "#f7c948",
      text: "#f8f2ff",
    },
  },
  {
    id: "dark",
    label: "Dark",
    preview: {
      bg: "#000000",
      panel: "#282828",
      accent: "#666666",
      text: "#ffffff",
    },
  },
  {
    id: "neon",
    label: "Neon",
    preview: {
      bg: "#0a0014",
      panel: "#26003f",
      accent: "#ff2bd6",
      text: "#f2e9ff",
    },
  },
  {
    id: "matrix",
    label: "Matrix",
    preview: {
      bg: "#000000",
      panel: "#00260c",
      accent: "#00ff41",
      text: "#a8ffbe",
    },
  },
  {
    id: "fire",
    label: "Fire",
    preview: {
      bg: "#120600",
      panel: "#3a1000",
      accent: "#ff6a00",
      text: "#ffe6cc",
    },
  },
  {
    id: "ice",
    label: "Ice",
    preview: {
      bg: "#061a2b",
      panel: "#0f3350",
      accent: "#7fd3ff",
      text: "#e6f7ff",
    },
  },
];

export function isThemeId(id: string): boolean {
  return THEMES.some((t) => t.id === id);
}

export function applyTheme(id: string) {
  const theme = isThemeId(id) ? id : "lacquer";
  document.documentElement.setAttribute("data-theme", theme);
  try {
    localStorage.setItem("theme", theme);
  } catch {}
  try {
    const accent = localStorage.getItem("accentColor");
    if (accent) document.documentElement.style.setProperty("--accent", accent);
    else document.documentElement.style.removeProperty("--accent");
    const settingsRaw = localStorage.getItem("editorSettings");
    if (settingsRaw) {
      const es = JSON.parse(settingsRaw);
      if (es.caretColor)
        document.documentElement.style.setProperty("--caret", es.caretColor);
      else document.documentElement.style.removeProperty("--caret");
      if (es.selectionColor)
        document.documentElement.style.setProperty(
          "--selection",
          es.selectionColor,
        );
      else document.documentElement.style.removeProperty("--selection");
    }
  } catch {}
}
