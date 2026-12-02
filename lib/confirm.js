// Confirmação dentro do app (no lugar do window.confirm do navegador).
// Uso: if (!(await confirmDialog({ title, message, confirmLabel }))) return;
let listener = null;

export function confirmDialog(opts) {
  const o = typeof opts === 'string' ? { message: opts } : opts;
  return new Promise((resolve) => {
    // sem o ConfirmHost montado (não deveria acontecer), cai no confirm nativo
    if (!listener) { resolve(window.confirm(o.message || o.title)); return; }
    listener({ ...o, resolve });
  });
}

export function subscribeConfirm(fn) {
  listener = fn;
  return () => { if (listener === fn) listener = null; };
}
