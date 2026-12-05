// Cor do card de perfil: até 2 cores (hex) → fundo sólido ou degradê.
export const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export const CARD_PRESETS = [
  { id: 'none', name: 'Padrão', colors: [] },
  { id: 'ouro', name: 'Ouro', colors: ['#F2B705', '#B8860B'] },
  { id: 'brasa', name: 'Brasa', colors: ['#FF7A18', '#AF002D'] },
  { id: 'poente', name: 'Pôr do sol', colors: ['#FF512F', '#F09819'] },
  { id: 'rosa', name: 'Rosé', colors: ['#FF5F6D', '#FFC371'] },
  { id: 'aurora', name: 'Aurora', colors: ['#7F00FF', '#E100FF'] },
  { id: 'oceano', name: 'Oceano', colors: ['#1E3C72', '#2A9DF4'] },
  { id: 'floresta', name: 'Floresta', colors: ['#134E5E', '#71B280'] },
  { id: 'menta', name: 'Menta', colors: ['#11998E', '#38EF7D'] },
  { id: 'grafite', name: 'Grafite', colors: ['#232526', '#5A5F66'] },
];

export function cleanColors(list) {
  return (Array.isArray(list) ? list : []).filter((c) => HEX_RE.test(c)).slice(0, 2).map((c) => c.toLowerCase());
}

export function gradientCss(colors) {
  const c = cleanColors(colors);
  if (!c.length) return null;
  return c.length === 1 ? c[0] : `linear-gradient(135deg, ${c[0]}, ${c[1]})`;
}

function luminance(hex) {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}

// props para o card: fundo + variáveis de texto com contraste (escuro sobre claro, claro sobre escuro)
export function cardTint(colors) {
  const c = cleanColors(colors);
  if (!c.length) return null;
  const light = c.reduce((t, x) => t + luminance(x), 0) / c.length > 0.4;
  return {
    className: 'tinted',
    style: light
      ? { background: gradientCss(c), borderColor: 'transparent', '--text': '#15171c', '--text-dim': 'rgba(21,23,28,.75)', '--text-faint': 'rgba(21,23,28,.6)', '--tile': 'rgba(0,0,0,.09)' }
      : { background: gradientCss(c), borderColor: 'transparent', '--text': '#ffffff', '--text-dim': 'rgba(255,255,255,.82)', '--text-faint': 'rgba(255,255,255,.65)', '--tile': 'rgba(0,0,0,.24)' },
  };
}
