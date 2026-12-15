import LegalPage from '@/components/LegalPage';
import { APP_NAME, CONTROLLER, CONTACT_EMAIL } from '@/lib/legal';

export const metadata = { title: 'Termos de Uso · Ferro & Ficha' };

export default function Termos() {
  return (
    <LegalPage title="Termos de Uso">
      <p>Estes termos valem para o uso do {APP_NAME}, um diário de treino de musculação. Ao criar a conta ou entrar, você confirma que leu e concorda com eles e com a <a href="/privacidade">Política de Privacidade</a>.</p>

      <h2>1. Quem pode usar</h2>
      <p>Maiores de 18 anos. Menores de 18 só com autorização e acompanhamento de um responsável legal, que responde pelo uso.</p>

      <h2>2. Sua conta</h2>
      <p>Você é responsável pelos dados que informa e por manter sua senha em segurança. Use uma conta por pessoa e não passe o acesso adiante. Avise se achar que alguém entrou na sua conta.</p>

      <h2>3. O que o app faz</h2>
      <p>Guarda suas fichas, academias e treinos; mostra estatísticas; permite um perfil, seguir pessoas, enviar fichas e comentar treinos. O serviço é gratuito e pode mudar, ter falhas ou sair do ar.</p>

      <h2>4. Saúde e treino</h2>
      <p>O {APP_NAME} é um caderno, não substitui médico, nutricionista ou profissional de educação física. Fichas, sugestões e cargas (suas, de amigos ou de professores) são por sua conta e risco. Se sentir dor ou desconforto, pare e procure um profissional.</p>

      <h2>5. Seu conteúdo</h2>
      <p>Treinos, fichas, fotos, comentários e o que mais você publicar continuam seus. Você nos autoriza a guardar e exibir esse conteúdo só para fazer o app funcionar, conforme o que você escolher (por exemplo, perfil público ou privado). Você garante que tem direito de publicar o que publica.</p>

      <h2>6. Convivência</h2>
      <p>Não é permitido: assediar, ameaçar ou expor outras pessoas; publicar conteúdo ilegal, ofensivo ou que viole direitos de terceiros; usar foto ou nome de outra pessoa se passando por ela; tentar invadir, sobrecarregar ou burlar o app; enviar spam. Podemos remover conteúdo e suspender contas que quebrem estas regras.</p>

      <h2>7. Professores</h2>
      <p>Quem atua como professor no app responde pelas fichas que envia. O app apenas entrega a ficha; não verifica a qualificação de ninguém.</p>

      <h2>8. Responsabilidade</h2>
      <p>Fazemos o possível para manter o app seguro e disponível, mas não garantimos funcionamento sem interrupções nem a ausência de erros. Faça backup do que for importante (em Configurações, Dados). Na medida permitida pela lei, não respondemos por perdas indiretas nem por lesões decorrentes de treinos. Nada aqui limita direitos que a lei garante a você, como os do Código de Defesa do Consumidor.</p>

      <h2>9. Encerrar a conta</h2>
      <p>Você pode excluir sua conta quando quiser, em Configurações. Isso apaga seus dados, sem volta. Também podemos suspender ou encerrar contas que violem estes termos.</p>

      <h2>10. Mudanças</h2>
      <p>Podemos atualizar estes termos. Quando a mudança for relevante, o app pede um novo aceite. Continuar usando depois do aviso vale como concordância.</p>

      <h2>11. Lei aplicável</h2>
      <p>Valem as leis do Brasil. Eventuais disputas podem ser levadas ao foro do seu domicílio.</p>

      <h2>12. Contato</h2>
      <p>Responsável pelo app: {CONTROLLER}.{CONTACT_EMAIL ? <> Dúvidas e pedidos: <a href={'mailto:' + CONTACT_EMAIL}>{CONTACT_EMAIL}</a>.</> : null}</p>
    </LegalPage>
  );
}
