/* ============================================================================
   MAKER MINEIRO — catálogo de geradores
   Para incluir um produto: crie o arquivo com { id, nome, parametros, padrao,
   gerar(k, cfg, txt) } e acrescente-o a esta lista. A loja, o orçamento e o
   painel passam a reconhecê-lo sozinhos.
   ========================================================================== */
import { mochilinha, mochilinhaNFC } from './mochilinha.js';
import chaveiro from './chaveiro.js';
import { tagMochila, tagLancheira, tagGarrafa, tagEstojo } from './identificadores.js';
import { marcador, lapis } from './papelaria.js';

export const PRODUTOS = [mochilinha, mochilinhaNFC, chaveiro, tagMochila, tagLancheira, tagGarrafa, tagEstojo, marcador, lapis];
export const produto = (id) => PRODUTOS.find((p) => p.id === id);
/** Versão gravada em cada pedido. Aumente quando mudar a geometria de algum produto. */
export const VERSAO_GERADORES = '1.0.0';
