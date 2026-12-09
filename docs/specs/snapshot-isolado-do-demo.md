# Amostra estável por servidor de demonstração

Cada instância criada com `createApp(pipelines)` consulta uma cópia
dos dados fictícios no momento da construção. Mutar depois o array ou
campos aninhados do chamador não deve alterar as respostas já servidas.
Uma segunda instância construída após a edição da amostra utiliza sua
própria cópia. Lista, detalhe, filtros e resumo mantêm o formato atual.
