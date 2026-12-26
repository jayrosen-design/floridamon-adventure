// Small helpers for the page.
export const $ = (id) => document.getElementById(id);
export const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
export const face = (id) => `data/pictures/${id}.webp`;
export const picture = (id, size, more) => make('img', { src: face(id), alt: '', width: size, height: size, ...more });
export const times = (n) => (n > 1 ? ` × ${n}` : '');
export const link = (href, text) => make('a', { href, target: '_blank', rel: 'noopener', textContent: text });

/** Copies text. Pages without https have no clipboard, so there the old way has to do. */
export async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* not allowed or not there */ }
  const box = make('textarea', { value: text });
  (document.querySelector('dialog[open]') ?? document.body).append(box);
  box.select();
  const ok = document.execCommand('copy');
  box.remove();
  return ok;
}

/** A button that copies text and says so. */
export function copies(button, text) {
  const said = button.nextElementSibling;
  button.addEventListener('click', async () => {
    const ok = await copy(text());
    button.focus();
    said.textContent = '';
    requestAnimationFrame(() => { said.textContent = ok ? 'Copied' : 'Could not copy'; });
    clearTimeout(button.off);
    button.off = setTimeout(() => { said.textContent = ''; }, 2600); // eslint-disable-line no-param-reassign
  });
}
