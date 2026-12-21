# Solicitação de matrícula do e-Campus (reconhecimento)

**Data:** 2026-12-19
**Tipo:** reconhecimento (nenhum código de produção alterado, nenhuma solicitação enviada)
**Método:** sessão real do aluno no Chrome, só leitura (GETs e nenhum POST que altere estado). Foram baixados o JS público da página e o guia antigo da PROEG. Nenhum dado pessoal (nome, matrícula, CPF, notas) foi copiado para cá.

## Por que a aba some

- O item **"Solicitação de Matrícula"** fica no menu lateral, dentro da aba **Serviços** (`#accordion`), e só é renderizado pelo servidor quando o período de matrícula está aberto. Fora do período ele não existe no HTML; não é CSS nem JS que esconde.
- A rota do controller é **`/ecampus/solicitacaoMatricula/index`** (o caminho sem `index` também resolve). Hoje ela responde **302 → `/ecampus/home/index`**, assim como as ações `gridOutrosCursos` e `loadDetalhesTurma`. O bloqueio é no servidor, para o controller inteiro; não dá para "des-esconder" pelo cliente.
- Rotas parecidas testadas (`/matricula`, `/matriculaAluno`, `/matriculaOnline`, `/solicitacaoMatriculaAluno`, etc.) dão 404 do Grails. Só `solicitacaoMatricula` existe.
- O JS público da página continua acessível fora do período: `/ecampus/js/app/solicitacaoMatricula.js` (~7 KB). É a melhor fonte do comportamento da tela.

## Como a tela funciona (pelo JS atual + guia da PROEG de 2020)

- Título **"Solicitação de Matrícula"**. Cabeçalho com matrícula, curso, **Período de Matrícula** e **Período Atual** (do guia).
- Bloco **"Turmas ofertadas"** com dois acordeões:
  - **"Disciplinas do curso"**: listagem renderizada pelo servidor no `index`, agrupada por tipo (ex.: OBRIGATÓRIAS) e período; cada disciplina é um `.accordion-disc` com seta `.expand-turma`, código e nome.
  - **"Disciplinas de outros cursos"**: busca por curso (`#curso` + `#buscar-por-curso`) ou código da disciplina (`#codDisc` + `#buscar-por-disc`). As duas fazem `POST /ecampus/solicitacaoMatricula/gridOutrosCursos` com `curso=<id>` ou `disc=<código>` e jogam o HTML em `#container-disc-outros-cursos`.
- Cada disciplina expande as turmas:
  - `.expand-turma` (id com sufixo) alterna `.turmas-<sufixo>` e esconde `.horarioDisc-<sufixo>`;
  - `.horarioTurma` alterna `.horarioTurma-<sufixo>`;
  - `.detalheTurma` faz `POST /ecampus/solicitacaoMatricula/loadDetalhesTurma` com `turma=<id>` e abre `#dialog-detalhes` com o HTML em `#dialog-container` (abas em `#dialog-tabs`);
  - cada turma tem checkbox `.check-turma` com id `check-<idDaTurma>` e valor com o nome/código da turma (colunas do guia: Cód. Turma, Qtd. Vagas, Qtd. Solicitações, Detalhes);
  - `.checkAll` marca/desmarca todas as turmas de uma disciplina (`.turmas-<sufixo> .check-turma`).
- **"Turmas marcadas para solicitação"**:
  - marcar um `.check-turma` acrescenta `<option value="<idDaTurma>">N. <rótulo></option>` ao `<select>` (múltiplo) `#solicitacoes`; desmarcar remove e renumera;
  - `.muda-prioridade` com ids `#up` / `#down` reordena as opções (prioridade), `#remove-prioridade` remove as selecionadas;
  - `checaMatricula()` marca os checkboxes das turmas que já estão em `#solicitacoes` ao carregar o grid.
- **Envio**:
  - form `#formSolicitacao`; no submit o JS marca todas as `option` de `#solicitacoes` como `selected` e envia;
  - o jQuery Validate exige o campo **`imagem`**, com a mensagem "O campo CÓDIGO DE VALIDAÇÃO é um campo obrigatório". Em outras páginas do e-Campus (ex.: `projetosLira`) esse mesmo campo usa JCaptcha: `<img id="image" src="/ecampus/jcaptcha/jpeg/image?id=<número>">` + `<input name="imagem" id="imagem">`. A confirmar no período se é exatamente assim na matrícula e se o id do captcha é o mesmo da sessão;
  - o guia avisa: **"A efetivação desta cancelará as solicitações anteriores não processadas!"**;
  - no sucesso aparece **"Operação realizada com Sucesso!"** e a tabela **"Turmas Solicitadas"** (Código, Disciplina, Turma, Curso), com Voltar/Imprimir. O espelho oficial também sai por `POST /ecampus/reportEspelhoSolicitacaoMatricula/index` (`ano`, `periodo`, `_action_report`), que hoje está acessível.
- Regras divulgadas no guia da PROEG (2020, a revalidar): a solicitação não é efetivada quando falta pré-requisito, a disciplina já foi cursada com aproveitamento, há conflito de horário ou não há vaga. A matrícula é uma **solicitação com ordem de prioridade**, não a alocação direta na vaga.

## O que isso implica para a feature

1. **Não dá para adiantar a leitura da tela real antes do período.** Sem o HTML real não sabemos os nomes exatos dos campos ocultos do `#formSolicitacao`, o nome do `select` de turmas, o formato exato das linhas da grade nem o captcha renderizado. Dá para deixar o esqueleto (schema das turmas escolhidas, UI no planejamento, allowlist/rotas) e capturar o primeiro HTML/network no dia em que abrir.
2. **Captcha + servidor sem estado:** o JCaptcha é preso à sessão (cookie `JSESSIONID`) e o aluno precisa ler o código entre abrir a tela e enviar. Isso exige duas idas ao e-Campus compartilhando a sessão, o que conflita com a regra atual de não guardar cookie/sessão. É a primeira decisão a tomar antes de desenhar a rota (ex.: manter a sessão só em memória por segundos, ou outro desenho).
3. O caminho de login é o mesmo do sync: `loginValida`, `setModulo/22`, perfil.
4. O guia de referência é o da PROEG de 2020 (ERE), com telas antigas; a estrutura de campos/ids foi confirmada pelo JS atual, mas os textos e o layout podem ter mudado.

## Fontes

- `solicitacaoMatricula.js` público: `https://ecampus.ufam.edu.br/ecampus/js/app/solicitacaoMatricula.js`
- Guia da PROEG: `https://edoc.ufam.edu.br/bitstream/123456789/1008/13/GUIA%20DO%20ALUNO_ERE_MODULO%20SOLICITACAO%20DE%20MATRICULA.pdf`
- Passo a passo recente divulgado pela UFAM (Instagram): Módulo Aluno → aba Serviços → "Solicitação de matrícula" → Disciplinas do curso/outros cursos → código de validação → Efetivar solicitação.
