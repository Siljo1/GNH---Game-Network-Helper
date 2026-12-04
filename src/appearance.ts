const THEME_KEY = "gnh-theme";
type Theme = "dark" | "light";

export function initAppearance() {
  const button = document.querySelector<HTMLButtonElement>("#themeToggle")!;
  let theme: Theme = "dark";
  try { theme = localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark"; } catch {}
  const apply = () => {
    document.documentElement.dataset.theme = theme;
    button.textContent = theme === "dark" ? "☀ Light" : "☾ Dark";
    button.title = `Switch to ${theme === "dark" ? "light" : "dark"} theme`;
    button.setAttribute("aria-label", button.title);
  };
  apply();
  button.addEventListener("click", () => {
    theme = theme === "dark" ? "light" : "dark";
    try { localStorage.setItem(THEME_KEY, theme); } catch {}
    apply();
  });
  void animateLogo();
}

async function animateLogo() {
  const logo = document.querySelector<HTMLImageElement>("#brandLogo");
  if (!logo || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  try { await logo.decode(); } catch { return; }
  const rect = logo.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const copy = logo.cloneNode() as HTMLImageElement;
  copy.removeAttribute("id"); copy.alt = ""; copy.setAttribute("aria-hidden", "true");
  copy.className = "startup-logo";
  Object.assign(copy.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
  document.body.append(copy);
  logo.style.opacity = "0";
  const scale = Math.min(3.2, (innerWidth - 100) / rect.width);
  const dx = innerWidth / 2 - rect.left - rect.width / 2;
  const dy = innerHeight / 2 - rect.top - rect.height / 2;
  try {
    await copy.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: 0, offset: 0 },
      { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: 1, offset: .12 },
      { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: 1, offset: .26 },
      { transform: "translate(0, 0) scale(1)", opacity: 1, offset: 1 },
    ], { duration: 2200, easing: "cubic-bezier(.22,.7,.3,1)" }).finished;
  } finally { logo.style.opacity = ""; copy.remove(); }
}
