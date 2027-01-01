# DevOps Control Center

**Navegação** · [Estado](#estado) · [Como executar](#como-executar) · [Testes](#testes) · [Código e estudo](docs/ENGENHARIA_REVERSA.md) · [API](docs/API.md)

API local para consultar e filtrar execuções de pipelines. O conjunto de dados atual é **demonstrativo**, não consulta GitHub Actions em tempo real. Endpoints: `GET /health` e `GET /api/pipelines?status=success|failure|running`.

O filtro opcional `repository` busca parte do nome sem diferenciar maiúsculas de minúsculas e pode ser combinado com `status`. O endpoint `GET /api/summary` informa o total, as contagens por estado e a taxa de sucesso das execuções concluídas. Quando não há execuções concluídas, `successRate` é `null`. O endpoint `GET /api/durations` agrega somente execuções concluídas, separando medições conhecidas e ausentes. Retorna mínimo, máximo e média em segundos (ou `null` sem medições), sem expor registros individuais. Aceita os filtros opcionais `repository` e `status=success|failure`, combináveis para comparar durações de sucessos e falhas sem misturar tempos parciais de execução em andamento.

O endpoint `GET /api/duration-budget?seconds=60` permite avaliar um limite de duração por execução concluída. O limite é inclusivo; a taxa considera apenas medições existentes e é nula quando não há medições. Trata-se de simulação sobre dados fictícios, não de SLA real.

`GET /api/duration-bands` resume a distribuição das durações medidas de execuções concluídas em quatro faixas exclusivas (até 30 s, acima de 30 até 60 s, acima de 60 até 300 s e acima de 300 s). Mantém medições ausentes separadas, exclui execuções em andamento e aceita os mesmos filtros de duração. Não retorna metadados individuais; contagens ainda podem ser sensíveis.

```bash
curl 'http://127.0.0.1:3000/api/pipelines?status=failure&repository=web'
curl http://127.0.0.1:3000/api/summary
curl http://127.0.0.1:3000/api/repository-summary
curl http://127.0.0.1:3000/api/durations
curl http://127.0.0.1:3000/api/duration-bands
curl 'http://127.0.0.1:3000/api/durations?repository=sample&status=failure'
curl 'http://127.0.0.1:3000/api/duration-budget?seconds=60&repository=sample'
```


<!-- mapa-arquitetura: referencia-2026-12-17 -->
O endpoint `GET /api/repository-summary` agrupa as execuções da amostra por nome exato de repositório, com totais, contagens por estado e taxa de sucesso. Aceita filtro opcional `repository`, sem retornar IDs ou outros detalhes de execuções. Nomes de repositórios ainda podem ser sensíveis.

## Mapa da arquitetura

API de demonstração com dados fictícios em memória, sem conexão ao GitHub Actions.

```mermaid
flowchart TD
  subgraph MAPA["Fluxo do projeto"]
    A("Entrada Node.js<br/>src/server.js")
    B("Validação da URL, filtros e cabeçalhos de resposta<br/>src/server.js")
    C("Amostra fictícia validada e isolada em JSON<br/>Índice por ID seguro · src/server.js")
    D("Listagem, detalhe, resumo global/por repositório, durações, faixas e limite de tempo JSON<br/>src/server.js")
    A -->|"atende requisições"| B
    B -->|"consulta"| C
    C -->|"fornece registros filtrados"| D
    B -->|"seleciona o formato da rota"| D
  end
  classDef componente fill:#f1f3ff,stroke:#8b80ad,color:#222440;
  classDef resultado fill:#e6f4ea,stroke:#82a993,color:#20362b;
  class A,B,C componente;
  class D resultado;
  style MAPA fill:#e4e8fb,stroke:#9b8cba,color:#232642;
```

Código e referência: [`src/server.js`](src/server.js) · [`docs/API.md`](docs/API.md).

## Estado

**MVP funcional / projeto inicial de portfólio — v0.1.1.** Implementa o núcleo descrito abaixo, mas não é produto pronto para produção.

## Como executar

Use Node.js 22, a mesma versão da CI. O projeto não tem dependências npm para instalar. A entrada da API é [src/server.js](src/server.js).

```bash
npm start
```

Em outro terminal, consulte a execução fictícia que falhou:

```bash
curl -fsS 'http://127.0.0.1:3000/api/pipelines/102'
```

Saída esperada:

```json
{"demo":true,"pipeline":{"id":102,"repository":"sample-web","status":"failure","durationSeconds":18}}
```

O campo `demo: true` identifica a amostra local. Nenhuma consulta é feita
ao GitHub Actions. Encerre `npm start` com Ctrl+C ao terminar.

## Testes

```bash
npm test
```

Os testes em [tests/](tests/) exercitam a API HTTP com dados fictícios: saúde, filtros, consulta por ID, paginação, resumo global/por repositório, durações, faixas e avaliação de limite de tempo de execuções concluídas. O GitHub Actions roda a mesma suíte em pushes e pull requests, inclusive contra o pacote fonte extraído.

## Pacote fonte (uso local)

`npm pack --ignore-scripts` cria o arquivo versionado `devops-control-center-0.1.1.tgz`. O manifesto inclui apenas código, documentação, testes e modelos de CI. Não é necessário instalar dependências: extraia em uma pasta vazia, entre em `package/` e execute `npm run verify` ou `npm start`.

`npm run verify:package` gera duas cópias do pacote, compara os bytes e verifica a suíte na extração isolada (Bash, tar, cmp e sha256sum). O pacote permanece privado, sem publicação no npm. A licença autoral não está definida; não há autorização documentada para redistribuição comercial. Para retornar à versão anterior, use um checkout da revisão anterior, que não requer migração de dados: a amostra existe apenas em memória. Veja [o histórico de versões](CHANGELOG.md).

## Segurança e limitações

Escuta somente em `127.0.0.1`. URLs de requisição malformadas recebem HTTP 400 com erro genérico, sem encerrar o servidor. Nenhuma credencial GitHub é solicitada; dados são fictícios. Ainda sem frontend, autenticação ou banco de dados. `createApp(pipelines)` recebe apenas amostras fictícias confiáveis do chamador, não arquivos ou dados arbitrários enviados por HTTP. Não exponha essa API em uma rede externa.

A construção de cada instância valida a amostra antes de criar o servidor.
Cada linha tem repositório não vazio e estado conhecido; a duração, quando
informada, deve ser numérica, finita e não negativa. IDs fornecidos precisam
ser inteiros positivos seguros (até 9.007.199.254.740.991), sem repetição. O
ID ausente ou nulo continua permitido para registros sem rota de detalhe.
Dados que não podem ser copiados ou serializados em JSON, como referências
cíclicas ou valores BigInt que apareçam nas respostas, são recusados no início.
IDs acima do limite na rota de detalhe retornam HTTP 400, sem arredondamento.
Para consultar todos os registros, omita os filtros. Valores explícitos vazios de
`status` ou `repository`, e caracteres de controle no filtro de repositório,
são recusados com HTTP 400 em vez de ampliar a consulta. Nas quatro rotas de consulta coletiva (lista, resumo, durações e limite de tempo), escapes percentuais malformados e sequências UTF-8 inválidas também recebem HTTP 400, sem reproduzir a consulta. Unicode válido e percentuais corretamente codificados continuam aceitos.
As respostas da aplicação, inclusive erros, incluem `Cache-Control: no-store` para evitar reutilização de amostras obsoletas em caches conformes. Métodos não suportados informam `Allow: GET` com HTTP 405. Isso não substitui autenticação nem impede que clientes registrem dados.
A cópia armazena a representação JSON de cada registro durante a
inicialização. Assim, mesmo metadados baseados em memória compartilhada não
mudam a lista ou o detalhe depois que a instância é criada. Prepare a amostra
antes de chamar `createApp`; não há garantia de leitura atômica durante
edições concorrentes no momento da construção.
Os campos adicionais são preservados conforme a serialização JSON;
use somente conteúdo fictício que possa ser divulgado.

## Desempenho de referência

Reproduza com `npm run benchmark` (somente loopback). Em Linux, Node 24.24.0, uma execução com 30 consultas HTTP sequenciais por rota após uma consulta de aquecimento (amostras sintéticas com 20 nomes de repositório e estados alternados). Tempos incluem o corpo JSON do cliente e são medições locais, não capacidade de produção.

| Tamanho da amostra | Listagem paginada p50 / p95 (ms) | Resumo p50 / p95 (ms) | Detalhe p50 / p95 (ms) |
| ---: | ---: | ---: | ---: |
| 3 | 0,877 / 24,794 | 0,561 / 0,855 | 0,573 / 0,715 |
| 1.000 | 0,656 / 1,280 | 0,499 / 0,806 | 0,332 / 0,430 |
| 10.000 | 1,021 / 5,303 | 0,771 / 1,719 | 0,328 / 0,744 |

A inicialização isolada, incluindo abertura da porta local, levou 4,315,
5,655 e 32,519 ms, respectivamente (uma amostra por tamanho, sem promessa
de latência constante).

A listagem aplica filtros e percorre a amostra em memória antes de cortar a página de até 10 registros nessas medições. O resumo percorre a amostra uma vez; o detalhe consulta o índice de IDs construído uma única vez na inicialização. Nenhuma integração, tráfego externo ou teste de carga concorrente foi executado.

## Evolução planejada

Adicionar cliente GitHub Actions de leitura com token de escopo mínimo, autenticação e painel React/TypeScript. Para distinguir essa evolução de propostas antigas, veja [como retomar o backlog histórico](docs/GUIA_DE_VALIDACAO.md#backlog-histórico).

---
Projeto de Engenharia de Software mantido na conta [juniordev830](https://github.com/juniordev830).

## Paginação de pipelines

`GET /api/pipelines` aceita `limit` (1 a 100) e `offset` (0 a 100.000), após aplicar os filtros `repository` e `status`. O retorno continua incluindo `pipelines` e agora traz `pagination: { total, offset, limit, hasNext }`. Sem parâmetros de paginação, o comportamento anterior de retornar todos os itens filtrados é preservado e `limit` no metadado é `null`.

Exemplo: `GET /api/pipelines?status=success&limit=10&offset=0`. Valores malformados ou fora dos limites retornam HTTP 400.

## Verificação antes de contribuir

O [guia de validação](docs/GUIA_DE_VALIDACAO.md) descreve o estado do código, as verificações reproduzíveis e os riscos a observar ao revisar novas alterações.

## Código e roteiro de estudo

Quais partes do contrato deveriam ficar estáveis ao trocar a amostra por uma fonte real? O [guia de engenharia reversa](docs/ENGENHARIA_REVERSA.md) reúne o mapa dos módulos e uma pergunta técnica baseada no projeto.

## Verificação em CI

`npm run verify` checa a sintaxe da entrada e executa a suíte HTTP. É o
comando usado pelo GitHub Actions e pelo [modelo de Harness CI](.harness/verify.yml).

O modelo é opcional e não configura gatilho nem deploy. Para usar em um projeto
Harness existente, substitua `SUBSTITUA_ORG`, `SUBSTITUA_PROJETO` e
`SUBSTITUA_CONECTOR_GITHUB` pelos identificadores de um conector autorizado,
confirme que o conector aponta para a conta dona do repositório e selecione
Node.js 22 na infraestrutura do runner. Importe o YAML e rode manualmente em
uma branch de teste. Nenhuma execução na conta Harness foi verificada aqui.
Veja a [especificação](docs/specs/001-verificacao-ci.md) e a
[documentação oficial de CI](https://developer.harness.io/docs/continuous-integration/use-ci/prep-ci-pipeline-components/).
