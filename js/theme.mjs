// Única preferencia persistida por el cliente. No acceder a reportes locales anteriores.
export function setupTheme() {
  try { document.body.classList.toggle('dark', localStorage.getItem('pulsomx-theme') === 'dark'); } catch { /* Tema funcional sin almacenamiento. */ }
  document.querySelector('#theme-toggle')?.addEventListener('click', () => {
    const dark = document.body.classList.toggle('dark');
    try { localStorage.setItem('pulsomx-theme', dark ? 'dark' : 'light'); } catch { /* Preferencia válida solo durante esta visita. */ }
  });
}
