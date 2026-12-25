(() => {
  const root = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: dark)');
  let choice;
  let toggle;

  function apply() {
    const dark = choice ? choice === 'dark' : system.matches;
    const next = dark ? 'dark' : 'light';
    if (root.dataset.theme !== next) root.dataset.theme = next;
    toggle?.setAttribute('aria-pressed', String(dark));
  }

  function sync() {
    try { choice = localStorage.getItem('theme'); } catch {}
    apply();
  }

  sync();
  system.addEventListener('change', apply);
  window.addEventListener('pageshow', sync);
  window.addEventListener('storage', event => {
    if (event.key === 'theme' || event.key === null) sync();
  });
  document.addEventListener('DOMContentLoaded', () => {
    toggle = document.querySelector('#theme');
    apply();
    toggle.onclick = () => {
      choice = root.dataset.theme === 'dark' ? 'light' : 'dark';
      apply();
      try { localStorage.setItem('theme', choice); } catch {}
    };
  });
})();
