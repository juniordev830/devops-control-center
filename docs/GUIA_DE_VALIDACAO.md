# Operação e qualidade — DevOps Control Center

## Escopo existente

API Node.js de pipelines demonstrativos, sem integração de execução real com GitHub Actions.

## Código e testes

`src/server.js`, `tests/server.test.js`, `tests/summary.test.js`, `package.json`.

## Reprodução local

`npm test` e script de início previsto em `package.json`; conferir `/health`, `/api/pipelines` e `/api/summary` em instância local.

Ao alterar funcionalidade, registrar no PR os comandos executados e os resultados; não tratar verificações não executadas como aprovadas.

## Cenários a incluir na regressão

Testar `tests/snapshot-validation.test.js` para amostras inválidas antes da inicialização, limites exatos de IDs seguros, campos extras JSON válidos e duração zero. Testar uma URL de requisição inválida via socket local, confirmando HTTP 400 e saúde posterior. Filtrar por status e repositório com resultados vazios; confirmar que successRate é null sem runs concluídos e que filtros não alteram os dados brutos. Para /api/duration-bands, conferir fronteiras 30/60/300, durações fracionárias, zero, ausência e execuções em andamento; a soma das faixas deve ser igual às medições e os parâmetros malformados devem retornar 400.

## Riscos e evolução

Para integração real, implementar cliente autenticado, paginação, cache e rotulagem da origem. Não anunciar dados simulados como dados ao vivo.

### Checklist de entrega

- [ ] Novo comportamento ligado a caso de uso real.
- [ ] Testes e exemplo documentados, quando aplicável.
- [ ] Nenhum segredo ou dado de cliente adicionado.
- [ ] Código revisado em branch, sem merge automático.

## Backlog histórico

A [issue #4](https://github.com/juniordev830/devops-control-center/issues/4)
registra o arquivamento administrativo de 77 PRs em 07/11/2026. É um
inventário histórico, não uma lista de falhas confirmadas na versão atual.

Neste repositório, o [PR #3](https://github.com/juniordev830/devops-control-center/pull/3)
propunha uma reconstrução como Cloud DevOps Lab. O PR foi fechado sem merge.
A versão documentada e testada aqui segue sendo a API local de dados
demonstrativos; o PR antigo não comprova que os recursos propostos estão disponíveis.

Para retomar um item, compare a necessidade original com o código e os testes
da branch padrão atual. Se já houver cobertura, registre as evidências em vez
de copiar o diff antigo. Se restar uma lacuna, isole-a em uma proposta pequena,
com o teste correspondente. Uma integração com GitHub Actions deve ser
validada separadamente; os testes locais deste repositório não usam credenciais
nem acionam pipelines reais.
