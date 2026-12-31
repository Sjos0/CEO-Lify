# Counter — segurança como está

Documento descritivo da superfície de segurança real do projeto (versão 1.10.2): onde os dados ficam, o que entra e sai do aparelho e quais limites existem hoje. Não é lista de desejos nem de regras futuras.

## Onde os dados ficam

- **Save 100% local.** O estado do jogo é um JSON no `localStorage` do WebView, na chave `ceolify-db` (`STORE_KEY` em `lib/localdb.ts`), com uma API interna que imita a do Firestore (coleções, documentos, `where`, batch). Não há login, conta de usuário, banco externo nem sincronização.
- **Sem telemetria.** Nenhum dado do jogador é enviado para servidor. A única chamada de rede do app é um `fetch` para a API pública do GitHub (`api.github.com/repos/Sjos0/Counter/releases`) para verificar se há versão nova (`lib/atualizacao.ts`); ela não envia dados do jogo.
- **Permissões Android:** apenas `INTERNET` e `REQUEST_INSTALL_PACKAGES` (esta para instalar a atualização baixada), conforme `android/app/src/main/AndroidManifest.xml`.

## Entradas e saídas do aparelho

- **Backup/restauração por arquivo.** O painel de backup (`components/BackupPanel.tsx`) exporta o JSON do save por um plugin Kotlin (`BackupPlugin.kt`) usando o seletor de arquivos do Android — o jogador escolhe onde salvar (inclusive Google Drive). A restauração lê um arquivo escolhido pelo jogador e substitui o save local. O arquivo de backup é JSON puro, sem criptografia nem assinatura: quem tem o arquivo tem o save inteiro, e um arquivo adulterado ou corrompido é aplicado como está (a validação presente é a de formato JSON ao importar; não há verificação de integridade nem de valores além disso — limite conhecido do desenho atual).
- **Atualização do app.** O aviso de atualização consulta os releases do GitHub e o plugin `UpdatePlugin.kt` só aceita baixar de URLs `https://github.com/Sjos0/...`, recusando qualquer outra origem. A instalação usa o instalador do Android, com confirmação do usuário.
- **Assinatura do APK.** O APK release é assinado no CI com keystore e senhas guardados nos secrets do GitHub Actions (`.github/workflows/android.yml`); nenhum segredo de assinatura está no repositório.

## Superfície e limites atuais

- Como não há servidor nem conta, não existe superfície de ataque remota contra dados de jogadores: não há API própria, autenticação para quebrar nem banco central para vazar.
- O save local não é protegido contra o próprio dono do aparelho: editar o JSON, restaurar backup modificado ou adiantar o relógio altera o jogo. Isso é característica do desenho single-player offline, não falha tratada pelo código — não há anti-cheat, ofuscação de save nem validação anti-jogador.
- Perda do aparelho ou limpeza dos dados do app apaga o save; a única cópia é o backup que o jogador exportou. Não há recuperação pela nuvem.
- O modo desenvolvedor presente no código (`components/DeveloperMode.tsx`) é uma tela interna do próprio app, sem credencial de servidor envolvida.
- Fórmulas e constantes do jogo estão no código-fonte público do repositório; nada do balanceamento é segredo.
