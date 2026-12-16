# Páginas autenticadas do e-Campus usadas pelo login

**Data:** 2026-12-16
**Tipo:** reconhecimento (nenhum código alterado)
**Método:** sessão real de aluno, aberta pelo próprio aluno no Chrome. Foi lida só a estrutura do DOM e das requisições. Nenhum valor pessoal (nome, matrícula, CPF, notas) foi copiado para cá. As formas dos valores aparecem mascaradas (`9` = dígito, `a` = letra).

## Login

- `GET /ecampus/home/login` traz um formulário `POST /ecampus/home/loginValida` com os campos `usuario` (texto, CPF), `senha` (password) e `enviar` (submit). Os campos não têm `autocomplete`.
- Não há token CSRF nem captcha no formulário.
- A página de login carrega `ssl.google-analytics.com/ga.js`, VLibras e jQuery 1.4.4. Nada disso nos afeta, porque o servidor não executa scripts da página.

## Perfis e módulo

- Depois do login, o cabeçalho tem um formulário `changePerfil` (`POST /ecampus/home/setPerfil`) com um `<select id="perfil">`. Os valores têm a forma `<id>-<matrícula>`, por exemplo `99-99999999` ("Aluno") e `9999-99999999` ("Aluno Desistente").
- **Um mesmo CPF pode ter mais de um perfil de aluno**, por exemplo quem trocou de curso. O perfil selecionado decide de qual matrícula saem as notas e o histórico. O login precisa tratar esse caso: usar o perfil ativo ("Aluno") e, se houver mais de um ativo, deixar o aluno escolher.
- O MeuCampus chama `GET /ecampus/home/setModulo/22` para ativar o módulo do aluno.
- O cabeçalho de toda página autenticada traz o nome completo, a matrícula e o horário da sessão. Nada disso entra no nosso whitelist.

## Módulos (segunda sessão, 2026-12-16)

- Logo depois do login, nenhum módulo está ativo: o menu mostra "Selecione um Módulo" e o seletor de perfil fica vazio. Nesse estado, `POST getNotas` responde **500**.
- Os módulos são links `GET /ecampus/home/setModulo/<id>`. Na conta observada: Aluno = **22**, Aluno Desistente = 141, Aluno Egresso = 121, Biblioteca = 81, Administrativo = 24, E-mail Institucional = 201, Pesquisa e Extensão = 2.
- Depois de `setModulo/22`, o seletor `#perfil` passa a listar "Aluno - <matrícula>" (selecionado) e "Aluno Desistente - <matrícula>", e o `getNotas` funciona. Ainda é preciso confirmar no smoke test como trocar de matrícula (`setPerfil`) e se o módulo 141 dá acesso às notas da outra matrícula.

## Notas e frequência do semestre

- **O HTML de `GET /ecampus/notasEFrequencia/index` não traz as notas.** Ele traz só o formulário `formReport`, com `ano` (`value` = ano atual) e `periodo` (o `option` com `selected` = período atual). Assim que a página carrega, o script `js/app/notasParciais.js` chama `buscar('')`, que faz o `POST getNotas` com `$("#formReport").serialize()`.
- Por isso o servidor precisa ler o `index`, tirar dele o ano e o período padrão e fazer `POST /ecampus/notasEFrequencia/getNotas` com `ano` e `periodo` (form-urlencoded). A resposta é um fragmento HTML. Semestres anteriores respondem do mesmo jeito.
- Amostra fictícia com a marcação real: `docs/research/2026-12-16-ecampus-amostras/getNotas-fragmento.html`.
- Detalhes de marcação: células vazias são `<td> </td>`; o peso vem com espaços e quebras de linha em volta (`\n 1x \n`); a situação também vem com espaços. Ícone EF: `<img src="/ecampus/images/skin/clean.png" alt="Notas Efetivadas" title="Notas Efetivadas">`. Situações vistas: `AP` e `RN`.
- Os códigos de `periodo` são `201` (1° semestre), `202` (2° semestre), `203` (férias do 1°), `204` (férias do 2°) e `401` (especial).
- O bloco de identificação ("Matrícula: …, Período: AAAA / N° Semestre, Curso: CÓDIGO - Nome, Período Atual: N") fica numa `table.tabelas`. Dele só interessam período e código do curso.
- As notas ficam em **duas tabelas `table.tabelas.grid-notas` paralelas, ligadas pela ordem das linhas**:
  - a primeira com `CÓD.`, `P1`, `E1`, …, `P10`, `E10`, `ME`, `PF`, `MF`, `FT`, `ST`, `EF`;
  - a segunda com `CÓDIGO`, `DISCIPLINA` e `TURMA`.
- Legenda publicada na própria página:

| Coluna | Significado | Forma observada |
|---|---|---|
| `PX` | peso do exercício X | `1x`, `2x`, `3x`, `4x` |
| `EX` | nota do exercício X | `9.99`, `99.99` (duas casas) |
| `ME` | média dos exercícios | `9.99` |
| `PF` | nota da prova final | `9.99` |
| `MF` | média final | `9.99` |
| `FT` | quantidade de faltas | inteiro |
| `ST` | situação | duas letras (ex.: `AP`) |
| `EF` | efetivação no histórico | vazio enquanto não efetivado; um ícone verde de check (✔) quando a nota já entrou no histórico (informado pelo dono) |

- **Os pesos são publicados**, e o número de avaliações varia por disciplina (de 2 a 4 na amostra, até 10 colunas). Uma disciplina sem nada lançado vem com a linha inteira vazia.
- Observações da amostra que precisam de confirmação na norma da UFAM antes de virar regra:
  - `ME` bate com a média ponderada de `EX` por `PX`.
  - Quando não houve prova final, `PF` e `MF` aparecem iguais a `ME`.
  - Num caso com prova final, `MF = (2·ME + PF) / 3`.
  - Frequência: o aluno reprova por falta abaixo de **75% de presença** (informado pelo dono). `FT` conta horas-aula: cada aula perdida soma **2 faltas** (informado pelo dono). Por isso, o limite em faltas é 25% da carga horária da disciplina, e as aulas que o aluno ainda pode perder são `⌊(limite − FT) / 2⌋`. A carga horária da disciplina não aparece nessa página; ela vem da matriz ou do histórico.
  - `EF` com o check significa que a disciplina já está no histórico. Nesse caso, a fonte da verdade da nota é o histórico, e a linha de notas parciais serve só de detalhe.
  - Ainda falta a lista completa de códigos de `ST`.

## Histórico Escolar Analítico (PDF)

- `GET /ecampus/reportHistoricoEscolarAnalitico/index` traz um formulário `POST` para o mesmo caminho com o botão `_action_report=Emitir Documento` (`target=_blank`).
- **Resposta: `200`, `application/pdf`, cerca de 26 KB, começa com `%PDF-1.4`.** É o mesmo documento que o aluno baixa à mão e que `parseTranscript` já lê. Ou seja, o login pode reaproveitar o parser e os testes atuais.

## Outros caminhos vistos no menu

`/ecampus/cienciaAlunoPE/index` (plano de ensino), `/ecampus/quadroHorarioGraduacaoRegular/index` (horário), `/ecampus/reportComprovanteMatricula/index`. Não fazem parte do escopo agora.
