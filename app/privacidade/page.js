import LegalPage from '@/components/LegalPage';
import { APP_NAME, CONTROLLER, CONTACT_EMAIL } from '@/lib/legal';

export const metadata = { title: 'Política de Privacidade · Ferro & Ficha' };

export default function Privacidade() {
  return (
    <LegalPage title="Política de Privacidade">
      <p>Aqui está, em linguagem simples, como o {APP_NAME} trata seus dados pessoais, conforme a Lei Geral de Proteção de Dados (LGPD, Lei 13.709/2018).</p>

      <h2>1. Quem cuida dos dados</h2>
      <p>Controlador: {CONTROLLER}.{CONTACT_EMAIL ? <> Contato para assuntos de privacidade: <a href={'mailto:' + CONTACT_EMAIL}>{CONTACT_EMAIL}</a>.</> : null}</p>

      <h2>2. Quais dados coletamos</h2>
      <ul>
        <li><b>Conta:</b> e-mail e senha (a senha é guardada de forma protegida, nunca em texto aberto).</li>
        <li><b>Perfil (opcional):</b> nome, @usuário, foto, bio, cor do cartão, exercícios em destaque e se o perfil é privado.</li>
        <li><b>Treino:</b> fichas, academias, treinos feitos (exercícios, cargas, repetições, duração, notas, nota e energia).</li>
        <li><b>Social:</b> quem você segue e quem segue você, fichas enviadas e recebidas, comentários.</li>
        <li><b>Avisos (opcional):</b> um identificador técnico do seu aparelho, fornecido pelo navegador, e o nome do navegador, só para entregar notificações.</li>
        <li><b>Aceite dos termos:</b> a versão aceita e a data.</li>
      </ul>
      <p>Não usamos anúncios, não vendemos seus dados e não usamos ferramentas de rastreamento ou análise de terceiros.</p>

      <h2>3. Para que usamos</h2>
      <p>Para fazer o app funcionar: guardar seus treinos, calcular estatísticas, mostrar seu perfil a quem você permitir, enviar fichas e avisos. Base legal: execução do serviço que você pediu e, para avisos, o seu consentimento (você liga e desliga quando quiser).</p>

      <h2>4. Quem vê o quê</h2>
      <p>Seus treinos, fichas e estatísticas são privados: só você vê. Seu perfil mostra nome, @, foto, cor e, se for público, bio, recordes em destaque e resumo de treinos. Perfil privado: só pessoas que você aceitar veem esses detalhes; nome, @ e foto continuam visíveis na busca para que te encontrem. Comentários em um treino aparecem para o dono do treino e para quem comentou.</p>

      <h2>5. Com quem compartilhamos</h2>
      <p>Só com quem opera a infraestrutura do app, que trata os dados por nossa conta:</p>
      <ul>
        <li><b>Supabase:</b> banco de dados, login e armazenamento de fotos (servidores nos Estados Unidos).</li>
        <li><b>Vercel:</b> hospedagem do site.</li>
        <li><b>Apple, Google e Mozilla:</b> serviços que entregam as notificações, se você ligar os avisos.</li>
      </ul>
      <p>Como esses serviços ficam fora do Brasil, seus dados podem ser tratados no exterior, com as proteções contratuais desses provedores. Também podemos divulgar dados se a lei ou uma ordem judicial exigir.</p>

      <h2>6. Cookies e armazenamento local</h2>
      <p>Usamos só o essencial: um cookie de sessão para manter você logado e armazenamento no aparelho para preferências (tema, cache de velocidade, avisos). Nada de cookies de publicidade.</p>

      <h2>7. Por quanto tempo guardamos</h2>
      <p>Enquanto sua conta existir. Ao excluir a conta, apagamos seus dados e suas fotos. Cópias técnicas de segurança dos provedores podem levar um tempo curto para expirar.</p>

      <h2>8. Seus direitos</h2>
      <p>Você pode confirmar que tratamos seus dados, acessar, corrigir, exportar, pedir a exclusão e revogar consentimentos. No app, em Configurações: editar perfil, tornar o perfil privado, desligar avisos, exportar um backup (Dados) e excluir a conta. Para qualquer outro pedido, fale com o responsável acima.</p>

      <h2>9. Segurança</h2>
      <p>Conexão criptografada, acesso aos dados restrito por regras no banco (cada pessoa só acessa o que é dela ou o que foi liberado). Nenhum sistema é 100% imune, e avisaremos se houver um incidente relevante.</p>

      <h2>10. Menores de idade</h2>
      <p>O app é para maiores de 18 anos. Menores só com autorização e acompanhamento de responsável legal. Se achar que um menor usa o app sem isso, avise para tomarmos providências.</p>

      <h2>11. Mudanças nesta política</h2>
      <p>Podemos atualizar esta política. Mudanças relevantes vêm com um novo aceite no app.</p>
    </LegalPage>
  );
}
