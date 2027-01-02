/** Foto do funcionário em pixel art; o arquivo é o nome sem acentos (ex.: otavio-nery). */
export const arquivoFoto = (nome: string) => `/funcionarios/${nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ /g, '-')}.png`;

export default function FotoFuncionario({ nome }: { nome: string }) {
  return <img src={arquivoFoto(nome)} alt={nome} width={64} height={64} className="h-16 w-16 shrink-0 rounded border border-gray-200 bg-white [image-rendering:pixelated]" />;
}
