# Histórico de versões

## Não publicado

- Filtro de duração por resultado concluído (sucesso/falha), combinável com repositório, para comparar tempos agregados sem registros individuais.

- Consulta de duração das execuções concluídas com contagens de medições ausentes, mínimo, máximo e média, sem misturar tempos em andamento.

- A amostra passa a materializar seus registros JSON na inicialização, impedindo que metadados de memória compartilhada mudem as respostas de uma instância existente.

- Filtros explícitos vazios ou com caracteres de controle deixam de ampliar a consulta involuntariamente.

- Validação da amostra antes de abrir uma porta: campos básicos, IDs seguros e serialização JSON.
- Consulta por índice de ID e rejeição de identificadores fora do intervalo seguro.

## 0.1.1

- URLs de requisição impossíveis de interpretar retornam HTTP 400, sem derrubar a API local nem devolver o valor recebido.
- Inclui a regressão HTTP e a verificação do pacote fonte reproduzível em ambiente extraído.

## 0.1.0

- API demonstrativa local com busca, consulta por ID, paginação e resumo de pipelines.
