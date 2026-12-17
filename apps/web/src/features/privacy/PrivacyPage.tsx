import { ChevronLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { BrandMark } from '@/components/BrandMark';
import { Card } from '@/components/Card';
import { Button } from '@/components/ui/button';

interface PrivacyPageProps {
  contact: string;
  onBack: () => void;
}

function Topic({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="grid gap-2 p-5">
      <h2 className="text-title3">{title}</h2>
      <div className="grid gap-2 text-body text-ink">{children}</div>
    </Card>
  );
}

export function PrivacyPage({ contact, onBack }: PrivacyPageProps) {
  return (
    <div className="mx-auto grid max-w-2xl gap-6 px-4 pt-[calc(env(safe-area-inset-top)+1rem)] pb-[calc(env(safe-area-inset-bottom)+2rem)] md:pt-10">
      <div className="flex items-center justify-between">
        <Button variant="ghost" className="-ml-3 h-11" onClick={onBack}>
          <ChevronLeft aria-hidden data-icon="inline-start" />
          Voltar
        </Button>
        <BrandMark />
      </div>
      <h1 className="text-large-title">Como tratamos seus dados</h1>

      <Topic title="Sua senha">
        <p>
          Quando você entra ou atualiza, o CPF e a senha vão do seu aparelho para o nosso servidor e dele direto para o e-Campus,
          só durante aquela atualização. Eles não ficam guardados, não vão para registros e não voltam na resposta. No fim, o
          servidor sai da sua sessão do e-Campus.
        </p>
      </Topic>

      <Topic title="O que fica no seu aparelho">
        <p>
          O histórico, as notas e as faltas do período ficam no armazenamento do navegador deste aparelho, para o app funcionar
          sem internet e quando o e-Campus sai do ar. O servidor não guarda nada disso.
        </p>
        <p>
          Com &quot;Não salvar neste aparelho&quot;, tudo some ao fechar a aba. &quot;Limpar dados&quot;, no menu, apaga tudo
          a qualquer momento.
        </p>
      </Topic>

      <Topic title="O que o servidor guarda">
        <p>
          Nada do seu histórico. Os PDFs que você envia são lidos na memória e descartados. Para evitar que a sua conta seja
          bloqueada (o e-Campus bloqueia depois de 5 senhas erradas), o servidor conta as tentativas por 15 minutos, guardando
          só um código derivado do CPF, que não permite recuperá-lo e some quando o servidor reinicia.
        </p>
      </Topic>

      <Topic title="Onde o app roda">
        <p>No Google Cloud, nos Estados Unidos. Seus dados passam por lá durante cada atualização e não ficam armazenados.</p>
      </Topic>

      <Topic title="A UFAM">
        <p>
          O Easy Grades não é da UFAM. A política de segurança da universidade pede que você não compartilhe a sua senha, então
          entrar com o e-Campus aqui é uma decisão sua. Se preferir, envie o PDF do histórico: esse caminho não usa senha.
        </p>
      </Topic>

      <Topic title="Contato">
        {contact ? (
          <p>
            Dúvidas ou pedidos sobre seus dados:{' '}
            <a href={`mailto:${contact}`} className="font-semibold text-pen-ink underline-offset-2 hover:underline">
              {contact}
            </a>
          </p>
        ) : (
          <p>Contato em breve.</p>
        )}
      </Topic>
    </div>
  );
}
