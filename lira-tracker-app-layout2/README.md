# Lira Tracker — novo aplicativo (Layout 2)

Código-fonte completo do novo layout aprovado (branco/vermelho), com tema
claro (padrão) e tema black selecionável em Ajustes,
em Expo + React Native + TypeScript. Dados de exemplo fictícios; estrutura
de API preparada para a plataforma, sem credenciais no código.

## Telas

Login animado (nativo e leve, sem vídeo embutido), Início, Veículos,
detalhe do veículo em movimento, Mapa, Fatura, Alertas, Ajustes de
notificações, Manutenção, Locações (só se habilitada no painel/API) e
Perfil. Menu inferior (Opção 3 aprovada): barra curva arredondada com
botão central circular vermelho elevado de Mapa/pino e Início, Veículos,
Fatura e Perfil ao redor, ícones modernos personalizados.

## Como rodar (desenvolvimento)

Requer Node.js 18+.

```bash
npm install
npm start          # abre o Expo; escaneie o QR Code com o Expo Go
npm run ios        # simulador iOS (Mac)
npm run android    # emulador/dispositivo Android
npm run typecheck  # tsc --noEmit
```

## Compilar iOS/Android (quando você aprovar)

Não foi gasto nenhum build. Quando quiser compilar, com a sua conta Expo/EAS:

```bash
npm install -g eas-cli
eas login
eas build:configure
eas build --platform ios
eas build --platform android
```

Confira antes: bundle id `com.liratracker.app` em `app.json`, ícone/splash
em `assets/` (logo atual; gerar tamanhos finais de loja a partir dela) e a
versão. Publicação nas lojas só com a sua aprovação explícita.

## Estrutura

- `App.tsx` — navegação por estado + menu inferior no fluxo
- `src/screens/` — uma tela por arquivo
- `src/components/` — UI compartilhada, menu inferior, mapa substituível
- `src/theme/theme.ts` — paletas claro/black, raios, área mínima de toque
- `src/theme/ThemeContext.tsx` — ThemeProvider/useTheme; padrão claro,
  escolha Claro/Black em Ajustes > Preferências > Tema, salva no aparelho
  (AsyncStorage) e aplicada na hora, sem reiniciar
- `src/data/` — tipos e dados fictícios de exemplo
- `src/services/api.ts` — cliente da API (base configurável, sem segredos)
- `assets/` — logo Lira Tracker, ícone e splash
- `docs/IOS-TOQUE.md` — auditoria de toque bloqueado no iOS e como testar

## Ligar nos dados reais

1. Trocar os mocks de `src/data/mock.ts` pelas chamadas de `src/services/api.ts`
   (ajustar caminhos conforme a API v1 real; token do login em armazenamento
   seguro, nunca fixo no código).
2. Mapa: padrão Mapbox. Trocar `MapMock` pela camada Mapbox mantendo os pins
   tocáveis; token via variável de ambiente do EAS, restrito ao app, nunca
   commitado. Google Maps só onde já estiver liberado para a empresa.
3. Fatura: somente valores reais do financeiro; sem Pix real, esconder o
   bloco Pix (nada de código inventado).
4. Bloquear: confirmação com modelo/placa já está na tela; validar permissão
   e veículo parado também no servidor. Nunca automático.
5. Locações: `account.rentalsEnabled` deve vir do painel/API por conta.
6. Marca por empresa: nome/logo/contato da empresa dona da conta nas telas
   compartilhadas.

## iOS — toque

Ver `docs/IOS-TOQUE.md`: sem overlays interceptando toque, menu no fluxo,
áreas de toque >= 48pt, SafeArea, teste com fonte ampliada e Zoom da Tela.

## Tema claro / black

O tema padrão é sempre o claro, mesmo com o iPhone em modo escuro. Em
Ajustes > Preferências > Tema, o cliente escolhe Claro ou Black; a troca é
imediata em todas as telas (login, menu inferior e modal incluídos) e a
escolha fica salva no aparelho para as próximas aberturas.
