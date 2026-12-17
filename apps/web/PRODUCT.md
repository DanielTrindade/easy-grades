# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Alunos de graduação da UFAM. No começo, os colegas próximos do dono (Engenharia de Software e amigos); depois, qualquer graduando da UFAM. Eles usam em dois momentos:

- **No celular, no dia a dia.** O app fica instalado como PWA e é aberto rapidamente entre aulas ou no ônibus para ver faltas e notas do semestre: quanto ainda pode faltar, que nota saiu, quanto precisa tirar.
- **No computador, planejando.** No notebook, o aluno monta o próximo semestre e consulta o fluxograma, o progresso e a previsão de formatura.

## Product Purpose

Acompanhamento acadêmico para quem estuda na UFAM. O app lê o histórico e as notas do semestre no e-Campus e a matriz publicada do curso e mostra progresso, CR, fluxograma, sugestões de disciplinas, previsão de formatura, projeção de CR e, com a entrada pelo e-Campus, frequência, notas parciais e projeção de notas do semestre em curso. Dá certo quando o aluno deixa de abrir o e-Campus para entender a própria situação e passa a decidir (faltar ou não, quanto estudar para a final, o que cursar) a partir do app.

## Positioning

O e-Campus mostra tabelas cruas, funciona mal no celular e sai do ar. O Easy Grades:

- **interpreta os números:** quanto falta para formar, quantas aulas ainda pode perder, quanto precisa tirar e quando forma;
- **funciona no celular e offline**, porque abre na hora com o que foi salvo;
- **ajuda a planejar o futuro:** simular semestres, ver o que destrava o quê e prever a formatura.

Tudo isso vem dos documentos oficiais do próprio aluno e da matriz publicada pela UFAM.

## Operating Context

- Fontes de dados:
  - o PDF "Histórico Escolar Analítico" (upload ou entrada pelo e-Campus);
  - a página "Notas e Frequência" do e-Campus;
  - a matriz curricular que o e-Campus publica sem autenticação.
- Regras acadêmicas da UFAM, da Resolução 023/2017-CONSEPE:
  - frequência mínima de 75%, com cada aula perdida contando 2 faltas;
  - aprovação direta com média dos exercícios (MEE) ≥ 8;
  - média final `(2·MEE + PF) / 3`, com aprovação a partir de 5.
- Ritmo do semestre: os professores lançam as notas aos poucos, muitas vezes só no fim. Fora do semestre, a matrícula é o momento de planejar.
- O aluno usa o app como PWA instalado no celular (iOS e Android) e no navegador do computador.

## Capabilities and Constraints

- Os dados do aluno ficam só no aparelho (IndexedDB). O servidor não guarda nada e não loga corpo, arquivo nem IP.
- A entrada pelo e-Campus faz a senha passar pelo servidor, que nunca a guarda. A política da UFAM não autoriza apps de terceiros, e o aluno precisa ser avisado disso na tela de login.
- Nada de scripts de terceiros, CDNs ou analytics; as fontes são hospedadas no próprio app.
- Textos em PT-BR.
- Termos do domínio: CR, matriz/currículo, versão, histórico, MEE, PF, MF, faltas, situação, efetivado no histórico, optativas, extensão, AACC.
- Sem notificações em segundo plano. As novidades aparecem quando o aluno atualiza.

## Brand Commitments

- O nome é **Easy Grades**.
- Voz: PT-BR, sentence case, tratamento por "você", sem rótulos em caixa alta e sem "→".
- O símbolo da marca é o de `apps/web/brand/icon.svg`.

## Evidence on Hand

- Dados de exemplo fictícios em `packages/core/src/__fixtures__/sample.ts`.
- Amostra fictícia da página de notas em `docs/research/2026-12-16-ecampus-amostras/`.
- Não existem depoimentos, números de uso ou parcerias institucionais. Nenhuma tela pode inventar isso, nem sugerir vínculo oficial com a UFAM.

## Product Principles

1. **Responder a pergunta, não mostrar a tabela.** Cada número vem com o que ele significa para a próxima decisão do aluno.
2. **No celular, o que mudou e o que está em risco primeiro.** Faltas perto do limite, nota nova e final necessária aparecem antes de qualquer estatística.
3. **Funcionar mesmo sem o e-Campus.** O app sempre abre com os últimos dados salvos e diz de quando eles são.
4. **Ser honesto sobre a fonte e o risco.** Mostrar de onde vem cada dado e o que acontece com a senha, sem prometer o que não depende do app.
5. **Regras acadêmicas só com evidência.** Fórmulas e limites seguem a norma da UFAM ou o documento real, nunca suposição.

## Accessibility & Inclusion

- Contraste WCAG verificado por teste em todos os modos (claro, escuro e alto contraste).
- Status sempre com ícone e texto, nunca só com cor.
- Movimento reduzido respeitado.
- Alvos de toque a partir de 44 px.
