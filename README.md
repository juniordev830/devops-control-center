# DevOps Control Center

**Navegação** · [Estado](#estado) · [Como executar](#como-executar) · [Testes](#testes) · [Código e estudo](docs/ENGENHARIA_REVERSA.md) · [API](docs/API.md)

API local para consultar e filtrar execuções de pipelines. O conjunto de dados atual é **demonstrativo**, não consulta GitHub Actions em tempo real. Endpoints: `GET /health` e `GET /api/pipelines?status=success|failure|running`.

O filtro opcional `repository` busca parte do nome sem diferenciar maiúsculas de minúsculas e pode ser combinado com `status`. O endpoint `GET /api/summary` informa o total, as contagens por estado e a taxa de sucesso das execuções concluídas. Quando não há execuções concluídas, `successRate` é `null`.

```bash
curl 'http://127.0.0.1:3000/api/pipelines?status=failure&repository=web'
curl http://127.0.0.1:3000/api/summary
```


<!-- mapa-arquitetura: referencia-2026-12-17 -->
## Mapa da arquitetura

API de demonstração com dados fictícios em memória, sem conexão ao GitHub Actions.

```mermaid
flowchart TD
  subgraph MAPA["Fluxo do projeto"]
    A("Entrada Node.js<br/>src/server.js")
    B("Rotas e validação de filtros<br/>src/server.js")
    C("Amostra fictícia isolada<br/>src/server.js")
    D("Listagem, detalhe e resumo JSON<br/>src/server.js")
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

**MVP funcional / projeto inicial de portfólio.** Implementa o núcleo descrito abaixo, mas não é produto pronto para produção.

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

Os testes em [tests/](tests/) exercitam a API HTTP com dados fictícios: saúde, filtros, consulta por ID, paginação e resumo. O GitHub Actions roda a mesma suíte em pushes e pull requests.

## Segurança e limitações

Escuta somente em `127.0.0.1`. Nenhuma credencial GitHub é solicitada; dados são fictícios. Ainda sem frontend, autenticação ou banco de dados.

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
