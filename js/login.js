import { request, csrf } from './api.mjs';
import { setupTheme } from './theme.mjs';
setupTheme();
const form = document.querySelector('#login-form');
const button = document.querySelector('#login-button');
const status = document.querySelector('#login-status');
let busy = false;
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  if (!form.reportValidity()) return;
  busy = true; button.disabled = true; status.textContent = 'Comprobando acceso…';
  try {
    await csrf();
    await request('/api/auth/login', { method: 'POST', body: { alias: form.elements.namedItem('alias').value, password: form.elements.namedItem('password').value } });
    form.elements.namedItem('password').value = '';
    // Login regenera sesión: el token anónimo ya no es válido.
    await csrf();
    location.replace('/');
  } catch (error) {
    status.textContent = error.status === 401 ? 'Credenciales inválidas.' : error.message;
    form.elements.namedItem('password').value = '';
  } finally { busy = false; button.disabled = false; }
});
