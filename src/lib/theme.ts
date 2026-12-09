// Clave de localStorage donde se guarda el tema elegido ("light" | "dark").
export const THEME_STORAGE_KEY = "kei-theme";

// Script inline que corre en <head> antes de pintar: aplica el tema guardado
// o, si no hay, el del sistema (prefers-color-scheme). Evita el parpadeo.
export const themeInitScript = `(function(){try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(t!=="light"&&t!=="dark"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.documentElement.dataset.theme=t}catch(e){}})()`;
