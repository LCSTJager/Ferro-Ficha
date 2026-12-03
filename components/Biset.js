import Icon from '@/components/Icon';

// Moldura que agrupa os dois exercícios de um bi-set. `right` = ações opcionais no topo.
export default function Biset({ children, right }) {
  return (
    <div className="biset">
      <div className="biset-label"><span><Icon name="link" size={13} /> Bi-set</span>{right}</div>
      {children}
    </div>
  );
}
