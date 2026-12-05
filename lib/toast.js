let listeners = [];
let idCounter = 0;

// action opcional: { label: 'Desfazer', onClick } — o aviso fica mais tempo na tela
export function toast(message, kind = '', action = null) {
  const id = ++idCounter;
  listeners.forEach((fn) => fn({ id, message, kind, action }));
}

export function subscribeToast(fn) {
  listeners.push(fn);
  return () => {
    listeners = listeners.filter((l) => l !== fn);
  };
}
