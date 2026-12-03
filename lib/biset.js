// Bi-set = dois exercícios vizinhos com o mesmo `groupId`. A lista continua plana
// (todo o resto do app, como histórico e estatísticas, segue enxergando exercícios
// individuais); só a exibição agrupa.
export function groupBlocks(exercises) {
  const blocks = [];
  (exercises || []).forEach((ex, i) => {
    const last = blocks[blocks.length - 1];
    if (ex.groupId && last && last.groupId === ex.groupId) last.idxs.push(i);
    else blocks.push({ key: (ex.groupId ? 'g' + ex.groupId : 'e') + '-' + i, groupId: ex.groupId, idxs: [i] });
  });
  return blocks;
}
