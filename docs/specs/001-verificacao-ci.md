# Especificação 001: verificação portátil da API

## Objetivo

Usar o mesmo comando de verificação localmente, no GitHub Actions e em um
pipeline Harness CI, sem mudar o serviço ou publicar artefatos.

## Aceitação

- `npm run verify` verifica a sintaxe da entrada da API e roda os testes HTTP
  existentes. Qualquer falha devolve código de saída não nulo.
- GitHub Actions preserva as verificações de push e PR em Node.js 22.
- O modelo Harness CI usa Node.js 22, executa a mesma verificação e não
  contém etapas de deploy, gatilhos, credenciais ou publicação.
- O modelo não substitui a CI atual. Sua execução no Harness depende de
  projeto e conector de repositório já autorizados.
