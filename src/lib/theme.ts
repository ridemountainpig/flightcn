export type ThemePreference = "light" | "dark";

export const THEME_STORAGE_KEY = "flightcn-theme";

/**
 * Runs in <head> before the first paint: applies the saved theme, or the
 * system one, as a `light` or `dark` class on <html> so nothing flashes.
 * The map components read the same class.
 */
export const themeInitScript = `(function(){var t=null;try{t=localStorage.getItem("${THEME_STORAGE_KEY}")}catch(e){}if(t!=="light"&&t!=="dark"){try{t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}catch(e){t="light"}}var c=document.documentElement.classList;c.remove("light","dark");c.add(t)})()`;
