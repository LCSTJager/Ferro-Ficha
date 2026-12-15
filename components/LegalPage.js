import BackButton from '@/components/BackButton';
import { APP_NAME, LEGAL_UPDATED } from '@/lib/legal';

// Moldura das páginas legais (públicas: abrem sem login).
export default function LegalPage({ title, children }) {
  return (
    <div className="legal">
      <div className="legal-top"><BackButton /><span className="faint">{APP_NAME}</span></div>
      <h1>{title}</h1>
      <p className="faint">Atualizado em {LEGAL_UPDATED}</p>
      {children}
    </div>
  );
}
