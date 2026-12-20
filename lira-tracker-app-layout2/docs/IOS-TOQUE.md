# iOS — auditoria de toque bloqueado

Objetivo: garantir que nenhum toque seja bloqueado no iPhone (botão que não
responde, lista que não rola, menu cobrindo item, campo que não foca).

## O que foi feito neste código

1. **Nenhum overlay absoluto cobrindo a tela.** Toda decoração absoluta
   (ruas/rota/brilhos do mapa, gráfico, divisórias, badge, fade do login,
   pulso do pino) usa `pointerEvents="none"`.
2. **Animação do login atrás do formulário.** Os campos estão utilizáveis
   imediatamente; a animação é nativa e leve (sem vídeo embutido), roda uma
   vez e respeita "Reduzir movimento" (`AccessibilityInfo.isReduceMotionEnabled`).
3. **Menu inferior (Opção 3) no fluxo, não absoluto.** Barra curva
   arredondada com botão central circular vermelho elevado (Mapa/pino) e
   Início, Veículos, Fatura e Perfil ao redor, ícones modernos
   personalizados, selecionado em vermelho com nome legível e ponto
   indicador. O espaço que o botão central "sobe" é reservado dentro do
   próprio menu (`paddingTop` do wrapper em `BottomMenu.tsx`); a elevação
   é `marginTop` negativo dentro desse espaço reservado, nunca sobre o
   conteúdo. Assim o botão elevado não cobre o último item de nenhuma
   lista nem rouba toque. O brilho avermelhado atrás do botão, o anel e
   os pontos são decoração com `pointerEvents="none"`; só os 5 itens
   (Pressable, centro com 64pt e o nome "Mapa" dentro da mesma área de
   toque) recebem toque, todos com `hitSlop`. Respeita o inset inferior
   (barra de gestos) via `react-native-safe-area-context`, e os nomes não
   têm altura fixa nem `allowFontScaling` desligado, para fonte ampliada
   não cortar "Veículos"/"Mapa".
4. **SafeArea** no topo/laterais (`SafeAreaView`) e inset inferior no menu.
5. **Listas com respiro final** (`LIST_BOTTOM_PADDING`) e
   `keyboardShouldPersistTaps="handled"` para o primeiro toque funcionar
   mesmo com o teclado aberto.
6. **Áreas de toque >= 48pt** (`MIN_TOUCH`) em botões, chips, itens de menu,
   olho da senha, stepper de velocidade e 2ª via, com `hitSlop` onde ajuda.
7. **Scroll dentro de scroll controlado:** só os filtros horizontais de
   Veículos rolam dentro da lista vertical, com `nestedScrollEnabled`.
   Nenhuma outra tela aninha ScrollView.
8. **Mapa sem briga de gesto:** o mapa tem altura própria; a lista rola
   abaixo dele. Pins são `Pressable` acima da decoração (`zIndex`/`elevation`)
   com `hitSlop={14}`. Ao trocar o mock por Mapbox, manter pins tocáveis
   acima do mapa e não colocar ScrollView transparente sobre o mapa.
9. **Modal de bloqueio correto:** fundo (`backdrop`) e cartão são irmãos;
   tocar no fundo cancela, o cartão fica acima (`zIndex: 2`) e os botões
   recebem o toque. `onRequestClose` tratado.
10. **KeyboardAvoidingView** só com `behavior="padding"` no iOS, envolvendo a
    rolagem do login — não cria camada tocável sobre os campos.
11. **Sem alturas fixas que cortam texto:** cartões usam `minHeight` e
    `flexWrap`; fonte ampliada faz o cartão crescer e a tela rolar.
    `allowFontScaling` não foi desligado em nenhum texto.
12. **zIndex/elevation** usados só onde há sobreposição real (pins, cartão
    do login sobre o topo, modal) — nunca para esconder camada tocável.

## Como testar no iPhone (antes de qualquer build de loja)

1. Rodar no Expo Go / development build e tocar, um por um: Entrar,
   biometria, olho da senha, Esqueci minha senha; chips de filtro em
   Veículos; cada veículo da lista (inclusive o último, rolando até o fim);
   pins do Mapa; Bloquear e Cancelar no modal; switches e stepper em
   Ajustes; 2ª via em Fatura; todos os itens do menu inferior, inclusive
   o botão central elevado de Mapa tocando no círculo e no nome "Mapa",
   e o último item de cada lista logo acima do menu (o botão elevado não
   pode cobrir nem roubar esse toque).
2. Repetir com **fonte ampliada** (Ajustes > Acessibilidade > Tela e Tamanho
   do Texto > Texto Maior) e com **Zoom da Tela** ligado — foi essa
   combinação que cortou "Meus veículos" no iPhone 17. Nada pode ficar
   cortado, sobreposto ou com texto quebrando letra por letra; o último
   veículo precisa aparecer inteiro acima do menu.
3. Testar com teclado aberto no login e na busca: o primeiro toque em
   Entrar / em um veículo tem que funcionar (não só fechar o teclado).
4. Testar com "Reduzir movimento" ligado: login abre parado e limpo.
5. Conferir em iPhone estreito e em Android, nas mesmas telas.
6. Trocar o tema em Ajustes > Preferências > Tema (Claro/Black): a troca é
   imediata, o seletor tem área de toque grande e seleção visível, e nenhum
   texto pode ficar ilegível ou cortado no black. Fechar e reabrir o app:
   a escolha continua; apagar/reinstalar volta ao padrão claro.

## Ao ligar dados reais

- Manter a mesma estrutura de camadas ao trocar o MapMock por Mapbox.
- Não adicionar banners/overlays absolutos sobre listas sem
  `pointerEvents="none"` ou área de toque própria e fechável.
- Qualquer novo modal segue o padrão do modal de bloqueio.
