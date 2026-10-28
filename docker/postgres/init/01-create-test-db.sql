-- Banco separado para os testes (make test), para nunca tocar nos dados de desenvolvimento.
-- Só roda quando o volume é criado; com um volume antigo, recrie com `docker compose down -v`.
CREATE DATABASE kairo_test;
