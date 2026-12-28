// Catálogo por tipo de loja. Preços de ferragens seguem a referência; o resto é regra nossa.
export type Loja = 'bijuterias' | 'ferragens' | 'roupas';
export interface Produto { id: string; nome: string; custo: number; estrelas: number }

const p = (id: string, nome: string, custo: number, estrelas: number): Produto => ({ id, nome, custo, estrelas });

export const CATALOGO: Record<Loja, Produto[]> = {
  ferragens: [
    p('alicate-universal', 'Alicate universal', 19.12, 5), p('arame-galvanizado', 'Arame galvanizado', 28.8, 5),
    p('arame-recozido', 'Arame recozido', 27.04, 4), p('parafuso', 'Parafuso (pacote)', 8, 4.3),
    p('arruela', 'Arruela (pacote)', 7, 5), p('martelo-de-madeira', 'Martelo de madeira', 16, 4.5),
    p('alicate-de-bico', 'Alicate de bico', 18, 4.8), p('chave-de-fenda', 'Chave de fenda', 9, 4),
    p('prego', 'Prego (pacote)', 5, 4.8), p('bucha', 'Bucha (pacote)', 6, 3.5),
    p('cadeado', 'Cadeado', 11, 4.5), p('dobradica', 'Dobradiça', 7.5, 4), p('macaneta', 'Maçaneta', 23.97, 4.5),
  ],
  bijuterias: [
    p('anel', 'Anel', 4, 4), p('brinco', 'Brinco', 3.5, 4), p('colar', 'Colar', 6, 4.5), p('pulseira', 'Pulseira', 3, 3.5),
    p('pingente', 'Pingente', 5, 4), p('tornozeleira', 'Tornozeleira', 2.5, 3.5), p('broche', 'Broche', 4.5, 3),
    p('tiara', 'Tiara', 7, 4.5), p('presilha', 'Presilha', 2, 3), p('relogio-simples', 'Relógio simples', 8, 4),
  ],
  roupas: [
    p('camiseta', 'Camiseta', 29, 4), p('camisa', 'Camisa', 48, 4.5), p('calca-jeans', 'Calça jeans', 72, 4.5),
    p('bermuda', 'Bermuda', 39, 4), p('vestido', 'Vestido', 85, 5), p('saia', 'Saia', 42, 4), p('jaqueta', 'Jaqueta', 109, 5),
    p('moletom', 'Moletom', 79, 4.5), p('meia', 'Meias (par)', 22, 3.5), p('bone', 'Boné', 25, 3.5),
  ],
};

export const MARGEM_SUGERIDA: Record<Loja, [number, number]> = {
  bijuterias: [30, 35], ferragens: [20, 25], roupas: [15, 20],
};

// Categorias usadas na compra e no estoque: [nome, ids]
export const CATEGORIAS: Record<Loja, [string, string[]][]> = {
  ferragens: [
    ['Ferramentas', ['alicate-universal', 'alicate-de-bico', 'martelo-de-madeira', 'chave-de-fenda']],
    ['Ferragens', ['arame-galvanizado', 'arame-recozido', 'parafuso', 'arruela', 'prego', 'bucha', 'cadeado', 'dobradica', 'macaneta']],
  ],
  bijuterias: [
    ['Joias', ['anel', 'brinco', 'colar', 'pulseira', 'pingente', 'tornozeleira', 'broche']],
    ['Acessórios', ['tiara', 'presilha', 'relogio-simples']],
  ],
  roupas: [
    ['Parte de cima', ['camiseta', 'camisa', 'jaqueta', 'moletom', 'vestido']],
    ['Parte de baixo e outros', ['calca-jeans', 'bermuda', 'saia', 'meia', 'bone']],
  ],
};
