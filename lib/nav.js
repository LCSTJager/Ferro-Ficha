// Pedido de navegação entre abas: "abra esta sessão assim que o Histórico aparecer".
let pendingSession = null;
export const requestOpenSession = (id) => { pendingSession = id; };
export const takePendingSession = () => { const id = pendingSession; pendingSession = null; return id; };
