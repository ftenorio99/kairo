import { DARK_QUERY, THEME_KEY } from "./theme";

// Script do <head> (SPEC-73): aplica o tema antes da primeira pintura, para a página não
// abrir clara e escurecer depois. Também acompanha a troca do tema do aparelho (com
// "Sistema") e a escolha feita em outra aba (evento storage). Repete a regra do
// resolveTheme, sem import, porque roda antes do React.
export const THEME_SCRIPT = `(function () {
  var key = ${JSON.stringify(THEME_KEY)};
  var media = window.matchMedia ? window.matchMedia(${JSON.stringify(DARK_QUERY)}) : null;
  function stored() {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }
  function apply() {
    var choice = stored();
    var dark = choice === "dark" || (choice !== "light" && !!(media && media.matches));
    var root = document.documentElement;
    if (dark) root.classList.add("dark"); else root.classList.remove("dark");
    root.style.colorScheme = dark ? "dark" : "light";
  }
  apply();
  if (media && media.addEventListener) media.addEventListener("change", apply);
  window.addEventListener("storage", function (event) {
    if (event.key === key || event.key === null) apply();
  });
})();`;
