'use client';
import { useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import Modal from '@/components/Modal';
import { isIOS, inAppBrowser } from '@/lib/push';

// Passo a passo para instalar o app (no iPhone é obrigatório para receber avisos).
export default function InstallGuide({ onClose }) {
  const ios = isIOS();
  const [canPrompt, setCanPrompt] = useState(false);
  useEffect(() => { setCanPrompt(!!window.__ffInstall); }, []);

  async function install() {
    const ev = window.__ffInstall;
    if (!ev) return;
    ev.prompt();
    await ev.userChoice.catch(() => {});
    window.__ffInstall = null;
    onClose();
  }

  const steps = ios
    ? [
      inAppBrowser() ? 'Abra este link no Safari (aqui dentro não dá).' : 'Abra o app no Safari.',
      <>Toque em <b>Compartilhar</b> <span className="step-ic"><Icon name="share" size={15} /></span> na barra do Safari.</>,
      <>Escolha <b>Adicionar à Tela de Início</b>.</>,
      'Abra pelo ícone novo e ligue os avisos no Perfil.',
    ]
    : [
      <>Toque nos <b>três pontinhos</b> do Chrome.</>,
      <>Escolha <b>Instalar app</b> (ou Adicionar à tela inicial).</>,
      'Abra pelo ícone novo e ligue os avisos no Perfil.',
    ];

  return (
    <Modal onClose={onClose}>
      <div className="modal-head"><h2>Instalar o app</h2><button className="icon-btn" onClick={onClose} aria-label="Fechar"><Icon name="x" /></button></div>
      <p className="faint" style={{ margin: '0 0 14px' }}>{ios ? 'No iPhone, sem instalar não chega aviso.' : 'Abre mais rápido e liga os avisos.'}</p>
      <ol className="guide-steps">
        {steps.map((s, i) => <li key={i}><span className="n">{i + 1}</span><span>{s}</span></li>)}
      </ol>
      {canPrompt && <button className="btn btn-primary" style={{ width: '100%', marginTop: 14 }} onClick={install}>Instalar agora</button>}
      <button className="btn" style={{ width: '100%', marginTop: 10 }} onClick={onClose}>Entendi</button>
    </Modal>
  );
}
