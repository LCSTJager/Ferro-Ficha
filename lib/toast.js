let listeners = [];
let idCounter = 0;

export function toast(message, kind = '') {
  const id = ++idCounter;
  listeners.forEach((fn) => fn({ id, message, kind }));
}

export function subscribeToast(fn) {
  listeners.push(fn);
  return () => {
    listeners = listeners.filter((l) => l !== fn);
  };
}
