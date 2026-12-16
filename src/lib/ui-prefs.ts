/** Cookie names for UI preferences that the server reads to avoid layout flashes. */
export const SIDEBAR_COOKIE = "sidebar_collapsed";

/** localStorage key for the light/dark choice; absent means follow the system. */
export const THEME_KEY = "regulars-theme";
export type ThemeChoice = "light" | "dark" | "system";

/** Runs in <head> before paint so a saved theme never flashes the other one. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;
