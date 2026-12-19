import type { EnrollmentOffer, EnrollmentSolicitation } from '@easy-grades/core';
import { ChevronLeft } from 'lucide-react';
import { useState } from 'react';
import { BrandMark } from '@/components/BrandMark';
import { Card } from '@/components/Card';
import { Button } from '@/components/ui/button';
import { pluralize } from '@/lib/format';
import { EnrollmentClassPicker } from './EnrollmentClassPicker';

export const ENROLLMENT_PREVIEW_HASH = '#/preview-matricula';

const sampleOffer: EnrollmentOffer = {
  courseCode: 'IE17',
  period: '2027/1',
  disciplines: [
    {
      code: 'ICC006',
      name: 'PROJETO E ANÁLISE DE ALGORITMOS',
      classes: [
        { id: '9001', classGroup: '01', vacancies: 30, requests: 14 },
        { id: '9002', classGroup: '02', vacancies: 30, requests: 9 },
      ],
    },
    {
      code: 'ICC330',
      name: 'FUNDAMENTOS DE CIBERSEGURANÇA E DESENVOLVIMENTO SEGURO',
      classes: [
        { id: '9003', classGroup: '01', vacancies: 25, requests: 21 },
        { id: '9004', classGroup: '02', vacancies: 25, requests: 18 },
      ],
    },
    {
      code: 'ICC412',
      name: 'PROCESSO DE DESENVOLVIMENTO DE SOFTWARE',
      classes: [
        { id: '9005', classGroup: '01', vacancies: 35, requests: 12 },
        { id: '9006', classGroup: '02', vacancies: 35, requests: 7 },
      ],
    },
    {
      code: 'ICC010',
      name: 'PROGRAMAÇÃO PARA WEB II',
      classes: [{ id: '9010', classGroup: '01', vacancies: 20, requests: 30 }],
    },
  ],
};

const plannedCodes = sampleOffer.disciplines.map((discipline) => discipline.code);

export function EnrollmentPreview() {
  const [selected, setSelected] = useState<string[]>(['9001', '9003']);
  const [validationCode, setValidationCode] = useState('');
  const [submitted, setSubmitted] = useState<EnrollmentSolicitation | null>(null);

  function handleSelectionChange(next: string[]) {
    setSelected(next);
    setSubmitted(null);
  }

  function handleValidationCodeChange(value: string) {
    setValidationCode(value);
    setSubmitted(null);
  }

  return (
    <main className="mx-auto grid max-w-3xl gap-6 px-4 pt-[calc(env(safe-area-inset-top)+1rem)] pb-[calc(env(safe-area-inset-bottom)+2rem)] md:pt-10">
      <div className="flex items-center justify-between">
        <Button variant="ghost" className="-ml-3 h-11" asChild>
          <a href="#/">
            <ChevronLeft aria-hidden data-icon="inline-start" />
            Voltar
          </a>
        </Button>
        <BrandMark />
      </div>

      <div className="grid gap-2">
        <span className="w-fit rounded-full border border-hairline bg-surface px-3 py-1 text-footnote font-medium text-ink-muted">
          Prévia · dados fictícios
        </span>
        <h1 className="text-large-title">Solicitação de matrícula</h1>
        <p className="text-body text-pretty text-ink-muted">
          Como o seletor deve aparecer no Planejamento quando o período de matrícula abrir no e-Campus. As turmas,
          vagas e solicitações abaixo são fictícias.
        </p>
      </div>

      <Card className="grid gap-6 p-5 md:p-6">
        <EnrollmentClassPicker
          offer={sampleOffer}
          plannedCodes={plannedCodes}
          selected={selected}
          validationCode={validationCode}
          onSelectionChange={handleSelectionChange}
          onValidationCodeChange={handleValidationCodeChange}
          onSubmit={setSubmitted}
        />
        {submitted && (
          <p role="status" className="rounded-group bg-pen-tint p-4 text-subhead text-pen-ink">
            Prévia: {pluralize(submitted.classes.length, 'turma marcada', 'turmas marcadas')} com o código “
            {submitted.validationCode}”. Nada foi enviado ao e-Campus.
          </p>
        )}
      </Card>

      <p className="text-footnote text-pretty text-ink-muted">
        Na versão real, as turmas vêm da página de Solicitação de Matrícula do e-Campus e o envio precisa do código da
        imagem (JCaptcha) e da sessão do aluno.
      </p>
    </main>
  );
}
