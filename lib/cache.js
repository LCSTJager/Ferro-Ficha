// Cache em memória (vive enquanto a aba estiver aberta) para o padrão
// "mostra o que já tem e atualiza por baixo": ao voltar numa página, o conteúdo
// anterior aparece na hora e os dados novos entram quando chegam.
const store = new Map();
export const peek = (key) => store.get(key);
export const put = (key, value) => { store.set(key, value); };
export const clearCache = () => store.clear(); // chamado no logout
