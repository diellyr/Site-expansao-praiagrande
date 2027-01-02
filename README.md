# Site-expansao-praiagrande

Site e painel do Ministério Expansão Jovem de Praia Grande. O site roda na Cloudflare. O conteúdo, os acessos e os arquivos enviados ficam no Supabase.

- [Usar o painel](#usar-o-painel)
- [Publicar na Cloudflare](#publicar-na-cloudflare)
- [Banco de dados no Supabase](#banco-de-dados-no-supabase)
- [Rodar no computador](#rodar-no-computador)
- [Onde fica cada coisa](#onde-fica-cada-coisa)

## Usar o painel

O painel fica em `/entrar`. O que for salvo aparece no site em poucos segundos.

Cada pessoa cria a própria conta em `/entrar`, na aba **Criar conta**, e só entra depois que um administrador aprova e escolhe a função dela.

| Função | O que acessa no começo |
| --- | --- |
| Administrador | Tudo: textos, fotos, vídeos, menu, usuários, permissões, configurações e histórico |
| Uma para cada departamento | O mesmo que o integrante, mais a página e a equipe do próprio departamento. Conselheiros também lê as conversas reservadas |
| Integrante | Avisos, escalas (confirma a sua), grupos, materiais e banco de ideias |

O que cada função vê ou muda é ajustado em **Permissões**, tela por tela. Só o administrador não tem limite. Um departamento novo ganha a sua função sozinho.

| Para | Abra |
| --- | --- |
| Mudar textos e fotos de uma página | A própria página, já com o acesso aberto, e o botão **Editar esta página**. Ou **Páginas** no painel |
| Mudar a capa do site (título, botões, foto) | **Páginas**, **Página inicial**, grupo **Abertura**. Sem outra foto escolhida, fica a do jovem em adoração |
| Criar uma página nova | **Páginas**, depois **Menu do site** para ela aparecer no menu |
| Colocar um evento | **Eventos** |
| Incluir ou corrigir um aniversariante | **Aniversariantes**. Basta o nome, o dia e o mês: a lista vale para todos os anos |
| Ver a festa do aniversário antes do dia | **Aniversariantes**, botão **Ver a festa**. No dia, o site abre com confetes e o nome aparece na página inicial com bexigas em volta |
| Mostrar a frente de uma igreja pelo Street View | **Congregações**, campo **Frente da igreja no Street View**. Cole o endereço da página do Google Maps. A vista abre a página da congregação. Na lista, ela só aparece quando não há foto da fachada |
| Enviar fotos | **Galeria** para álbuns, **Biblioteca de mídia** para o resto |
| Colocar um vídeo | **Vídeos**, com o link do YouTube ou um arquivo |
| Escolher como as fotos e os vídeos aparecem e se trocam | **Fotos e transições**, só para administradores. A prévia mostra o site com a escolha antes de salvar. Cada álbum pode ter um jeito só dele |
| Escolher como passam as fotos dos integrantes na página inicial | **Fotos e transições**, parte **Integrantes e departamentos**: para que lado correm, a velocidade, o tamanho e quem aparece. As fotos são trocadas em **Integrantes**, ou em **Departamentos** quando a pessoa só está na equipe |
| Aprovar uma conta nova | **Usuários**, aba **Pedidos**. Escolha a função e aprove. Antes, confirme com a pessoa: o site não confere e-mail nem telefone |
| Dar acesso a alguém sem esperar o cadastro | **Usuários**, botão **Dar acesso a alguém**. O painel cria a senha provisória, que a pessoa troca no primeiro acesso, e a mensagem pronta para enviar |
| Mudar a função de alguém ou bloquear | **Usuários**, no nome da pessoa |
| Escolher o que cada função acessa | **Permissões** |
| Atender quem esqueceu a senha | **Usuários**, aba **Pedidos**. Gere uma nova senha provisória |
| Recuperar algo apagado | **Histórico**, botão **Desfazer** |
| Saber quantas pessoas visitam o site, de onde vêm e o que procuram | **Observabilidade**. Começa só com os administradores. Para outra função ver, libere em **Permissões** |
| Medir a procura de um cartaz ou de um link | Ponha `?utm_source=cartaz` no fim do endereço, com a palavra que quiser. Ela aparece em **Observabilidade**, no quadro **De onde as pessoas vêm** |
| Ver se o banco está enchendo ou se alguma tabela ficou aberta | **Saúde do banco**, só para administradores |
| Mudar contato, redes sociais, música e aparência no Google | **Configurações** |

O site começa fora do Google. Quando estiver pronto para ser encontrado, ligue **Deixar o Google mostrar o site** em Configurações. As páginas de integrantes e de aniversariantes ficam sempre de fora, para proteger os menores de idade.

## Publicar na Cloudflare

O site está no ar no Worker `site-expansao-praiagrande`: https://site-expansao-praiagrande.diellyr.workers.dev

O que se muda no painel aparece sozinho. Só mudanças no código precisam de uma nova publicação, e cada uma ganha um número: acrescente uma linha no topo do histórico em [version.md](version.md). O painel mostra esse número embaixo do logotipo.

Para a Cloudflare publicar sozinha a cada envio para a branch `main`, ligue o Worker a este repositório uma única vez:

1. Em **Workers & Pages**, abra `site-expansao-praiagrande` e vá em **Settings > Builds > Connect**.
2. Escolha **GitHub**, este repositório e a branch `main`. O comando de build (**Build command**) é `npm run build` e o de publicação (**Deploy command**) é `npx cf deploy --prebuilt`. Não deixe o `npx wrangler deploy` que a Cloudflare sugere: ele para com erro neste projeto.

Para usar o domínio da Expansão, abra **Settings > Domains & Routes > Add > Custom Domain** no mesmo Worker. O domínio precisa estar na mesma conta da Cloudflare.

Não há variáveis para preencher: o endereço e a chave pública do Supabase já estão em `src/config/supabase.ts`.

Para publicar pelo computador:

```bash
npx cf login
```

```bash
npm run deploy
```

## Banco de dados no Supabase

O banco é criado pelos arquivos de `supabase/migrations`, em ordem. Quem protege os dados são as regras de acesso (RLS) de cada tabela, não o site.

Depois das migrações, faltam três passos em um projeto novo:

1. Criar o primeiro usuário em **Authentication**, com o e-mail já confirmado, e deixá-lo com `papel = 'admin'` e `status = 'ativo'` na tabela `perfis`. As outras contas são criadas pelo painel ou pelas próprias pessoas em `/entrar`.
2. Carregar o conteúdo de `seed/`. Pode rodar mais de uma vez, sem duplicar:

   ```bash
   ADMIN_EMAIL=... ADMIN_SENHA=... node supabase/semear.mjs
   ```

3. Publicar a função `supabase/functions/usuarios`, que cria contas e senhas, com a verificação de JWT desligada. Criar a própria conta é aberto, com limite de envios. Para o resto, ela confere sozinha se quem chamou é administrador.

Recomendado: em **Authentication > Sign In / Providers**, desligue **Allow new users to sign up**. O cadastro do site passa pela função `usuarios` e não depende dessa opção. Quem se cadastrasse por fora também nasceria esperando aprovação, mas sem o limite de envios.

O próprio banco cuida de duas tarefas por dia, com a extensão `pg_cron`, que as migrações ligam: medir o espaço usado, às 3h, e apagar as visitas com mais de 13 meses, às 3h17. O horário da medição se muda em **Saúde do banco**.

Se o banco estiver fora do ar, o site continua aberto com o conteúdo de `seed/`. Os aniversariantes ficam só no banco, sem cópia no código. No plano gratuito, o Supabase pausa o projeto depois de uma semana sem uso. As visitas ao site contam como uso.

## Rodar no computador

Precisa do Node 22.23.4 ou mais novo.

```bash
npm ci
```

```bash
npm run dev
```

O site abre em `http://localhost:4321`, ligado ao banco publicado. Para usar outro banco, crie um arquivo `.env` com `PUBLIC_SUPABASE_URL` e `PUBLIC_SUPABASE_CHAVE`.

Para conferir as regras de acesso em uma cópia local do banco (`npx supabase start`):

```bash
SUPABASE_URL=... SUPABASE_CHAVE=... SERVICO=... node supabase/testar-regras.mjs
```

O teste cria e apaga usuários e registros, por isso só aceita a cópia local. Ele usa também a função `usuarios`, que o `npx supabase start` já liga.

## Onde fica cada coisa

| Pasta | O que tem |
| --- | --- |
| `src/pages` | As páginas do site, a entrada e o painel |
| `src/componentes`, `src/estilos` | As peças visuais e o estilo |
| `public/midia/capa`, `public/fontes` | A foto da capa em vários tamanhos, com um recorte para o celular, e as letras do site |
| `src/scripts` | O que roda no navegador de quem visita: menu, formulários, festa, a contagem de visitas (`visitas.ts`), o que aparece ao rolar (`entradas.ts`), a galeria (`galeria.ts`, `palco.ts` e o embalo de quem arrasta, em `rastro.ts`), as fotos dos integrantes na página inicial (`rostos.ts`), a foto e o vídeo que crescem até a tela cheia (`voo.ts`) e as animações do celular (`aceso.ts` ao rolar, `toque.ts` ao tocar) |
| `src/painel` | O painel. `catalogo.ts` é a lista única de módulos: monta o menu, protege as telas e alimenta as permissões |
| `src/servicos`, `src/dados` | Busca do conteúdo no banco, com `seed/` de reserva, e os endereços do site antigo |
| `src/dominio` | Regras de datas, eventos, links e textos, e as opções de Fotos e transições (`movimento.ts`) |
| `seed` | O conteúdo inicial do site |
| `supabase` | Banco, regras de acesso, função das contas e testes |
| `version.md` | O número da versão e o que mudou em cada uma |
