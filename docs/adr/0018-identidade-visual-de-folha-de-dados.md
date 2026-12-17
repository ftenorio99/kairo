# ADR 0018: Identidade visual de folha de dados técnica

**Status:** aceito; raio e marca substituídos pelo [ADR 0024](0024-identidade-visual-da-familia.md) · **Data:** 2026-11-10 · **Origem:** issue #91

## Contexto

O visual do kairo seguia o Kinetic Clarity, exportado do Stitch: azul primário, cantos de 8 a 24 px, sombras suaves e IBM Plex Sans. O código nem chegou a seguir o documento por completo, e a Geist do scaffold continuou carregada. O usuário quer um software sem a cara de interface gerada por IA (fabrica#45) e escolheu como referência a linguagem de folha de dados técnica da demo Stratum STR-1, da galeria do Impeccable. A troca vale para todas as telas e é dividida entre a fundação (#91) e as issues de cada grupo de telas (#92 a #95).

## Decisão

O kairo adota a identidade de folha de dados técnica, com:

- tinta quase preta (`#121212`) sobre neutros quentes;
- vermelho `#c8102e` como marca e erro, e âmbar para urgência e atraso;
- cantos retos sem exceção e profundidade por fios de 1 px, sem sombra;
- Archivo no texto e JetBrains Mono em horários, datas e contadores.

O `docs/design.md` é a fonte da verdade dessa identidade, e os tokens do shadcn em `src/app/globals.css` são o ponto único de aplicação no código.

## Alternativas consideradas

| Alternativa                                                                        | Por que não                                                                                                                            |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Manter o Kinetic Clarity e só corrigir a fonte                                     | Mantém a paleta azul e os cantos arredondados, que estão entre os vícios típicos de interface gerada por IA apontados pelo Impeccable. |
| Copiar a referência inteira, com seções numeradas, cabeçalho e rodapé de documento | O usuário escolheu só a linguagem visual e a fonte mono; os elementos de documento não servem a uma agenda.                            |
| `DESIGN.md` do Impeccable em paralelo ao `docs/design.md`                          | Dois arquivos com a mesma informação divergem; decidido na fabrica#45.                                                                 |

## Consequências

- Toda tela nova segue o `docs/design.md`. O uso de `rounded*` e de sombras deixa de ser permitido, e um teste ponta a ponta confere isso nas páginas principais.
- O vermelho deixa de ser uma cor só de erro: a mensagem de erro precisa de texto claro, e não apenas da cor, para ser reconhecida.
- O âmbar vira token, mas os atrasos só ganham marca visual quando uma issue pedir.
- Os testes que conferem cor ou fonte passam a depender da nova paleta.
