'use client';

import { useState, useEffect } from 'react';
import { X, BookOpen, ChevronRight } from 'lucide-react';

interface WikiDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function WikiDrawer({ isOpen, onClose }: WikiDrawerProps) {
  const [selectedArticle, setSelectedArticle] = useState<string | null>(null);

  // Reset selected article when drawer closes
  useEffect(() => {
    if (!isOpen) {
      setTimeout(() => setSelectedArticle(null), 300);
    }
  }, [isOpen]);

  if (!isOpen && !selectedArticle) return null;

  return (
    <>
      {/* Backdrop */}
      <div 
        className={`fixed inset-0 bg-black/50 z-50 transition-opacity duration-300 ${isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        onClick={onClose}
      />

      {/* Drawer */}
      <div 
        className={`fixed bottom-0 left-0 right-0 w-full max-w-[480px] mx-auto bg-white rounded-t-3xl shadow-2xl z-50 transition-transform duration-300 ease-in-out flex flex-col ${isOpen ? 'translate-y-0' : 'translate-y-full'}`}
        style={{ height: '85vh' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-100">
          <h2 className="text-xl font-bold text-gray-900">
            {selectedArticle ? 'Artigo' : 'Wiki'}
          </h2>
          <button 
            onClick={selectedArticle ? () => setSelectedArticle(null) : onClose}
            className="p-2 bg-gray-100 rounded-full hover:bg-gray-200 transition-colors text-gray-600"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-4 pb-32">
          {!selectedArticle ? (
            // Article List
            <div className="space-y-3">
              <button
                onClick={() => setSelectedArticle('main')}
                className="w-full text-left p-4 rounded-2xl border bg-white border-gray-200 shadow-sm hover:border-purple-300 hover:bg-purple-50 transition-all"
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-[#9C27B0] text-white">
                    <BookOpen size={20} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-bold text-gray-900 truncate">
                      CEO Game - Simulação de Negócios
                    </h3>
                    <p className="text-sm text-gray-500 truncate mt-0.5">
                      Guia do Iniciante e Sumário
                    </p>
                  </div>
                  <ChevronRight size={20} className="text-gray-400" />
                </div>
              </button>

              <button
                onClick={() => setSelectedArticle('guia')}
                className="w-full text-left p-4 rounded-2xl border bg-white border-gray-200 shadow-sm hover:border-purple-300 hover:bg-purple-50 transition-all"
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-[#4CAF50] text-white">
                    <BookOpen size={20} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-bold text-gray-900 truncate">
                      Guia ao Iniciante
                    </h3>
                    <p className="text-sm text-gray-500 truncate mt-0.5">
                      Como iniciar no jogo
                    </p>
                  </div>
                  <ChevronRight size={20} className="text-gray-400" />
                </div>
              </button>
              <button
                onClick={() => setSelectedArticle('turnos')}
                className="w-full text-left p-4 rounded-2xl border bg-white border-gray-200 shadow-sm hover:border-purple-300 hover:bg-purple-50 transition-all"
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-blue-500 text-white">
                    <BookOpen size={20} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-bold text-gray-900 truncate">
                      Turnos
                    </h3>
                    <p className="text-sm text-gray-500 truncate mt-0.5">
                      Informações Gerais
                    </p>
                  </div>
                  <ChevronRight size={20} className="text-gray-400" />
                </div>
              </button>
              <button
                onClick={() => setSelectedArticle('rodadas')}
                className="w-full text-left p-4 rounded-2xl border bg-white border-gray-200 shadow-sm hover:border-purple-300 hover:bg-purple-50 transition-all"
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-green-500 text-white">
                    <BookOpen size={20} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-bold text-gray-900 truncate">
                      Rodadas
                    </h3>
                    <p className="text-sm text-gray-500 truncate mt-0.5">
                      Informações Gerais
                    </p>
                  </div>
                  <ChevronRight size={20} className="text-gray-400" />
                </div>
              </button>
            </div>
          ) : selectedArticle === 'main' ? (
            // Article Reader - Main
            <div className="space-y-6 animate-in fade-in duration-300">
              <div className="border-b border-gray-100 pb-4">
                <h1 className="text-2xl font-bold text-gray-900 mb-2">CEO Game - Simulação de Negócios</h1>
                <p className="text-sm text-[#9C27B0] font-medium">Guia Oficial</p>
              </div>

              <div className="prose prose-sm max-w-none text-gray-700 space-y-4">
                <h2 className="text-xl font-bold text-gray-900">Domine o Mercado!</h2>
                
                <p>
                  Já pensou em dominar o mercado, ser um empresário de sucesso e fazer muito dinheiro?
                  Pois então, assuma a cadeira de CEO nesta complexa simulação em forma de jogo.
                  Gerencie múltiplos negócios e fique bilionário!
                </p>

                <p>
                  O Ceogame é um jogo para dispositivos móveis de simulação de negócios que visa educar e divertir ao mesmo tempo.
                  O universo do jogo abrange tópicos relevantes como Gestão, Empreendedorismo, Contabilidade, Financeiro, Pesquisa, Inovação, Marketing, Tecnologia etc.
                </p>

                <div className="bg-gray-50 p-5 rounded-2xl border border-gray-100 mt-6">
                  <h3 className="text-lg font-bold text-gray-900 mb-4">Sumário</h3>
                  <ul className="grid grid-cols-1 gap-3 text-sm">
                    <li 
                      className="flex items-center gap-2 cursor-pointer text-[#9C27B0] font-bold hover:underline"
                      onClick={() => setSelectedArticle('guia')}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[#9C27B0]"></span> Guia ao Iniciante
                    </li>
                    <li 
                      className="flex items-center gap-2 cursor-pointer text-[#9C27B0] font-bold hover:underline"
                      onClick={() => setSelectedArticle('turnos')}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[#9C27B0]"></span> Turnos
                    </li>
                    <li 
                      className="flex items-center gap-2 cursor-pointer text-[#9C27B0] font-bold hover:underline"
                      onClick={() => setSelectedArticle('rodadas')}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[#9C27B0]"></span> Rodadas
                    </li>
                    <li className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-gray-400"></span> Regiões</li>
                    <li className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-gray-400"></span> E-mail e Relatórios</li>
                    <li className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-gray-400"></span> Atividade em Tempo Real</li>
                    <li className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-gray-400"></span> Serviços e Estrutura</li>
                    <li className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-gray-400"></span> Estoque e Mostruário</li>
                    <li className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-gray-400"></span> Formas de Pagamentos</li>
                    <li className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-gray-400"></span> Funcionários (Comprador, Repositor, Vendedor, Assistente Financeiro, Assistente de Marketing, Gerentes de Rede, Operador de Caixa)</li>
                    <li className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-gray-400"></span> Financeiro e Patrimônio</li>
                    <li className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-gray-400"></span> Rede de Negócio e Gerenciamento</li>
                    <li className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-gray-400"></span> Apoiador, Imobiliárias e Bancos</li>
                  </ul>
                </div>

                <div className="mt-8 p-4 bg-blue-50 text-blue-800 rounded-xl text-sm text-center">
                  Mais dúvidas? Acesse o nosso Discord.
                </div>
              </div>
            </div>
          ) : selectedArticle === 'guia' ? (
            // Article Reader - Guia ao Iniciante
            <div className="space-y-6 animate-in fade-in duration-300">
              <div className="border-b border-gray-100 pb-4">
                <h1 className="text-2xl font-bold text-gray-900 mb-2">Guia ao Iniciante</h1>
                <p className="text-sm text-[#4CAF50] font-medium">Como iniciar no jogo</p>
              </div>

              <div className="prose prose-sm max-w-none text-gray-700 space-y-5">
                <p>
                  <strong>O começo é simples! Abra um negócio:</strong> A partir da Home, clique em Negócios, Empresas e depois no botão <span className="inline-block bg-gray-200 px-2 py-0.5 rounded text-xs font-bold">+</span> no canto superior direito da tela.
                </p>

                <p>
                  Na tela de Ofertas, selecione a Loja de Bijuterias ou a Loja de Ferragens, analisando os dados de Faixa de Preço e Margem de Lucro:
                </p>

                <ul className="space-y-3 bg-gray-50 p-4 rounded-xl border border-gray-100">
                  <li>
                    A <strong>Loja de bijuterias</strong>, por ter uma faixa de preço mais acessível, recebe mais visitantes e, consequentemente, mais compras. Porém, a margem de lucro é menor do que na Loja de Ferragens. <br/>
                    <span className="text-red-500 text-xs font-bold uppercase">(Loja de bijuterias desativada no momento)</span>
                  </li>
                  <li>
                    Na <strong>Loja de Ferragens</strong>, a margem de lucro é maior, mas o investimento inicial também é. O investimento em Funcionários, Serviços e Estruturas também será maior.
                  </li>
                </ul>

                <p>
                  A faixa de preço apresentada é o preço de custo dos produtos. O preço de venda será o preço de custo acrescido da margem de lucro.
                </p>

                <h3 className="text-lg font-bold text-gray-900 pt-4 border-t border-gray-100">Funcionários e Automação</h3>

                <p>
                  Quando necessário, contrate alguns Funcionários para automatizar seu negócio, diminuindo as suas ações manuais e, assim, gastando menos Turnos. Nos primeiros dias, talvez você prefira fazer todas as ações manuais, economizando dinheiro do salário de Funcionários.
                </p>

                <p>
                  Comece contratando um <strong>Comprador</strong>, um <strong>Repositor</strong> e um <strong>Vendedor</strong>. Funcionários de maior qualidade trabalham com mais produtos por vez. Lembre-se de analisar o custo dos salários, que deverá ser pago por Rodada (correspondente a um dia real e a um mês fictício no tempo do jogo), para evitar falir o seu negócio.
                </p>

                <p>
                  Em funcionários, você poderá alterar suas funções de acordo com seu agrado; Uma dica sobre isso é que produtos de maior valor rendem mais lucros, os de maior qualidade agradam mais, os equilibrados são os de melhor custo/benefício para o consumidor e, ainda assim, haverão visitantes que preferem os de menor preço ou pior qualidade, então monte a sua melhor estratégia.
                </p>

                <div className="bg-purple-50 p-4 rounded-xl text-purple-900 text-sm font-medium border border-purple-100">
                  💡 Você poderá sair do jogo e esperar ele gerar lucros para você, pois ele roda mesmo estando fora do App! Bom né?!
                </div>

                <h3 className="text-lg font-bold text-gray-900 pt-4 border-t border-gray-100">Evolução e Finanças</h3>

                <p>
                  Contrate os Serviços de publicidades aos poucos até conseguir contratar todos. Quanto mais publicidade, mais visitantes vão vir a sua loja, acarretando em mais vendas possíveis. Lembrando que todos os investimentos em seu negócio valem a pena, mas você deve ficar atento aos custos por Rodada.
                </p>

                <p>
                  É recomendado, nas primeiras lojas, dar prioridade em evoluir a área dos funcionários, pois nelas o fluxo de venda de produtos é maior e será necessário mais funcionários para suprir esta demanda. Lembrando que, quanto mais vendedores, mais chances de venda (maior conversão de vendas).
                </p>

                <p>
                  É recomendado pagar as contas apenas da rodada atual no inicio, porém, se você já estiver evoluído no game e com dinheiro sobrando, poderá adiantar as contas das Rodadas futuras.
                </p>

                <ul className="list-disc pl-5 space-y-1 text-red-600">
                  <li>Deixar de pagar as contas essenciais fará com que a sua loja não abra e não gere vendas.</li>
                  <li>Deixar de pagar funcionários fará com que eles deixem de exercer suas funções.</li>
                  <li>Deixar de pagar serviços fará com que os serviços não sejam prestados a sua loja.</li>
                </ul>

                <p>
                  Ao investir/evoluir tudo o que precisa em seu negócio, junte dinheiro para abrir o próximo negócio. Você poderá abrir uma outra loja do mesmo ramo de atividade e, eventualmente, montar uma Rede de Negócios ou poderá investir no próximo Ramo de Atividade.
                </p>

                <p>
                  Em Financeiro você poderá sacar o dinheiro da sua loja para o seu cofre pessoal e assim fundar o seu próximo negócio.
                </p>

                <div className="mt-8 p-6 bg-gray-50 rounded-2xl border border-gray-200 text-center space-y-3">
                  <p className="text-sm font-medium text-gray-900">
                    Nos canais do Discord, os próprios players se ajudam e tiram dúvidas entre si, não deixe de participar por favor!
                  </p>
                  <p className="text-sm text-gray-600">
                    O game ainda está em sua fase Alpha, então ainda há muito por vir! Fique ligado nas próximas atualizações! Pedimos também que nos ajude com feedbacks construtivos em nossos canais do Discord!
                  </p>
                  <p className="text-[#9C27B0] font-bold mt-4">
                    A equipe Ceogame agradece por participar e curtir o jogo!!
                  </p>
                </div>
              </div>
            </div>
          ) : selectedArticle === 'turnos' ? (
            // Article Reader - Turnos
            <div className="space-y-6 animate-in fade-in duration-300">
              <div className="border-b border-gray-100 pb-4">
                <h1 className="text-2xl font-bold text-gray-900 mb-2">Turnos</h1>
                <p className="text-sm text-blue-500 font-medium">Informações Gerais</p>
              </div>

              <div className="prose prose-sm max-w-none text-gray-700 space-y-5">
                <p>
                  Os turnos no ceogame são, basicamente, a quantidade de ações que um jogador pode realizar em sequência.
                </p>

                <div className="bg-blue-50 p-4 rounded-xl border border-blue-100 text-blue-900">
                  <p className="font-bold mb-1">Regeneração</p>
                  <p className="text-sm">Os turnos vão de 0 a 50, sendo regenerado um turno a cada 5 minutos, até o limite de 50.</p>
                </div>

                <p>
                  Caso o jogador fique sem turnos, não poderá realizar novas ações que os demandem e precisará aguardar a regeneração para voltar a realizá-las.
                </p>

                <h3 className="text-lg font-bold text-gray-900 pt-4 border-t border-gray-100">Ações que gastam turnos:</h3>
                <ul className="space-y-2 bg-gray-50 p-4 rounded-xl border border-gray-100">
                  <li className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-red-500"></span> Fundar um negócio.</li>
                  <li className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-red-500"></span> Comprar produtos para o seu negócio.</li>
                  <li className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-red-500"></span> Contratar e demitir Funcionário.</li>
                  <li className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-red-500"></span> Alocar produtos nas áreas de venda.</li>
                  <li className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-red-500"></span> Alterar quantidade e preço de produtos.</li>
                  <li className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-red-500"></span> Evoluções na Estrutura do negócio.</li>
                  <li className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-red-500"></span> Contratar e Cancelar Serviços.</li>
                  <li className="text-sm text-gray-500 italic mt-2">Entre outras.</li>
                </ul>

                <h3 className="text-lg font-bold text-gray-900 pt-4 border-t border-gray-100">Ações que NÃO gastam turnos:</h3>
                <ul className="space-y-2 bg-gray-50 p-4 rounded-xl border border-gray-100">
                  <li className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-green-500"></span> Visualizar Relatórios de Venda.</li>
                  <li className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-green-500"></span> Acompanhar a Atividade em Tempo Real do negócio.</li>
                  <li className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-green-500"></span> Visualizar informações de produtos, Mostruário, Estoque, funcionários e Serviços.</li>
                  <li className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-green-500"></span> Ler E-mails.</li>
                  <li className="text-sm text-gray-500 italic mt-2">Entre outras.</li>
                </ul>
              </div>
            </div>
          ) : selectedArticle === 'rodadas' ? (
            // Article Reader - Rodadas
            <div className="space-y-6 animate-in fade-in duration-300">
              <div className="border-b border-gray-100 pb-4">
                <h1 className="text-2xl font-bold text-gray-900 mb-2">Rodadas</h1>
                <p className="text-sm text-green-500 font-medium">Informações Gerais</p>
              </div>

              <div className="prose prose-sm max-w-none text-gray-700 space-y-5">
                <p>
                  As rodadas são os meses fictícios no tempo do jogo e equivalem a um dia na vida real.
                </p>

                <div className="bg-green-50 p-4 rounded-xl border border-green-100 text-green-900">
                  <p className="font-bold mb-1">Duração</p>
                  <p className="text-sm">Cada rodada se inicia a meia noite (0:00hrs) e termina as 23:59 de um dia real.</p>
                </div>

                <h3 className="text-lg font-bold text-gray-900 pt-4 border-t border-gray-100">Algumas funções do jogo são baseadas nas Rodadas, como:</h3>
                <ul className="space-y-3 bg-gray-50 p-4 rounded-xl border border-gray-100">
                  <li className="flex gap-3">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#9C27B0] shrink-0 mt-2"></span> 
                    <span>As contas a pagar e a receber, devem ser pagas por rodada.</span>
                  </li>
                  <li className="flex gap-3">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#9C27B0] shrink-0 mt-2"></span> 
                    <span>Os serviços com prazo determinado, duram X rodadas.</span>
                  </li>
                  <li className="flex gap-3">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#9C27B0] shrink-0 mt-2"></span> 
                    <span>Um relatório de cada negócio chegará ao fim de cada rodada nos E-mails.</span>
                  </li>
                  <li className="flex gap-3">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#9C27B0] shrink-0 mt-2"></span> 
                    <span>O Fluxo de Caixa e Evolução Patrimonial são organizados por rodada.</span>
                  </li>
                  <li className="text-sm text-gray-500 italic mt-2">Entre outras coisas.</li>
                </ul>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
