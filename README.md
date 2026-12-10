# Мой гардероб

Приложение на React + Vite с гостевым демонабором, входом по email и паролю или через Google и личным гардеробом в Supabase. [Архитектура](ARCHITECTURE.md) · [Согласованный план](docs/plans/SUPABASE_INTEGRATION_PLAN_2026-12-01.md)

**Открыть приложение** — [«Мой гардероб» на GitHub Pages](https://og-tazik.github.io/My-wardrobe/).

## Запуск

Скопируйте `.env.example` в `.env.local` и заполните `VITE_SUPABASE_URL` и `VITE_SUPABASE_PUBLISHABLE_KEY`. Значения доступны в **Connect** проекта Supabase. Локальный файл исключён из Git.

```sh
npm install
npm run dev -- --port 5173 --strictPort
```

Для запуска тестов используйте `npm test`. Для просмотра локальной сборки выполните `npm run build`, затем `npm run preview`.

## Playwright smoke

Smoke по умолчанию запускается на опубликованном сайте. Используйте отдельный подтверждённый аккаунт Supabase, в гардеробе которого уже есть низ и обувь, сочетающиеся с белым верхом. Тест создаёт одну вещь с уникальным именем и удаляет её вместе с сохранённым комплектом.

Установите зависимости и тестовый Chromium один раз. Затем передайте `SMOKE_TEST_EMAIL` и `SMOKE_TEST_PASSWORD` через окружение терминала. Пример для `zsh` скрывает ввод пароля.

```zsh
npm ci
npx playwright install chromium
read -r 'SMOKE_TEST_EMAIL?Почта тестового аккаунта: '
read -rs 'SMOKE_TEST_PASSWORD?Пароль: '
printf '\n'
export SMOKE_TEST_EMAIL SMOKE_TEST_PASSWORD
npm run test:smoke
unset SMOKE_TEST_EMAIL SMOKE_TEST_PASSWORD
```

Чтобы проверить локальный Vite с настроенным Supabase, запустите его в отдельном терминале, затем выполните `SMOKE_TEST_BASE_URL=http://127.0.0.1:5173/ npm run test:smoke` с теми же переменными. Команда `npm run test:smoke -- --headed` показывает тестовый браузер.

Терминал выводит имена шагов. После прогона выполните `npx playwright show-report` и откройте сценарий → **Test Steps**. При сбое раскройте отмеченный шаг, чтобы увидеть проверку и строку теста. Трассировка, скриншоты и видео отключены, чтобы данные аккаунта не попадали в артефакты.

## Публикация на GitHub Pages

В **Settings → Pages → Build and deployment → Source** выберите **GitHub Actions**. В **Settings → Environments → github-pages → Deployment branches and tags** проверьте, что окружение разрешает публикацию из `main`.

Для подключения Supabase добавьте `VITE_SUPABASE_URL` и `VITE_SUPABASE_PUBLISHABLE_KEY` в **Settings → Secrets and variables → Actions → Variables → Repository variables**. Возьмите Project URL и публичный ключ (`sb_publishable_…`) из Supabase. Vite включает эти значения в клиентскую сборку для `main`. Если переменные добавили после сборки, откройте последний запуск для `main` с актуальным `deploy.yml` и нажмите **Re-run all jobs**.

- Для pull request в `main` откройте **Checks → Test and build**. Там видны `npm ci`, `npm test` и сборка с базовым путём `/My-wardrobe/`. [Workflow](.github/workflows/deploy.yml)
- Для пуша в `main` откройте **Actions → CI and deploy to GitHub Pages → нужный запуск**. В **Test and build** видны установка, тесты, сборка и загрузка папки `dist`. В **Summary → Artifacts** доступен `github-pages-<номер попытки>` до истечения срока хранения.
- **Publish to GitHub Pages** запускается после успешной проверки пуша в `main` и публикует артефакт этого запуска. Ссылку на сайт можно открыть у задания публикации. [Запуски workflow](https://github.com/og-tazik/My-wardrobe/actions/workflows/deploy.yml) · [Опубликованный сайт](https://og-tazik.github.io/My-wardrobe/)

### Итоги проверки 10 декабря 2026

- Прошли `npm run build` и `npm run build -- --base=/My-wardrobe/`. В HTML пути к JS, CSS и значку начинаются с `/assets/` для локальной сборки и с `/My-wardrobe/assets/` для Pages.
- В Chrome с тестовыми ответами Supabase обе сборки вернулись на свой базовый путь и обменяли код PKCE на сеанс. Проверены личная вещь с фото, избранное, восстановление после обновления, выход, вход по паролю, а также продолжение добавления вещи и сохранения образа через Google.
- На GitHub Pages проверены девять гостевых вещей и первые три из 16 сочетаний. После публикации исправления подтверждены загрузка новой сборки, открытие диалога входа и переход к выбору аккаунта Google. [Успешный запуск публикации](https://github.com/og-tazik/My-wardrobe/actions/runs/48432725375)
- На GitHub Pages вход через Google вернул на `/My-wardrobe/` без параметров OAuth. Загрузились две личные вещи с фотографиями и один сохранённый образ. После обновления той же вкладки сеанс и данные восстановились. Выход вернул девять демовещей и гостевое «Избранное».
- Отдельно проверен вход по email и паролю в тот же аккаунт на GitHub Pages. Загрузились те же две личные вещи с фотографиями и тот же сохранённый образ. После обновления сеанс и данные сохранились, а после выхода вернулся гостевой режим. [Порядок проверки](#проверка-входа-на-github-pages)

## Настройка Supabase Dashboard

1. В **SQL Editor → New query** вставьте и один раз выполните [миграцию гардероба](supabase/migrations/20261201000100_wardrobe.sql). Она создаёт таблицы, ограничения, RPC, политики доступа и закрытый bucket.
2. В **Authentication → Sign In / Providers** включите Email. В **Authentication → Users → Add user** создайте учебные аккаунты с паролем и включите **Auto Confirm User**. Самостоятельная регистрация по email и сброс пароля пока не предусмотрены.
3. Для физического удаления фото разверните [`wardrobe-photo-cleanup`](supabase/functions/wardrobe-photo-cleanup/index.ts) через **Edge Functions → Deploy a new function → Via Editor**. Добавьте случайный секрет `WARDROBE_CLEANUP_TOKEN` в **Edge Functions → Secrets**. Выключите проверку JWT для этой функции. Запрос авторизуется по этому секрету внутри функции. [Развёртывание через Dashboard](https://supabase.com/docs/guides/functions/quickstart-dashboard)
4. В **Vault** создайте секрет `wardrobe_cleanup_token` с тем же значением. Включите **Cron** и расширение `pg_net`. Создайте в Cron задание типа **SQL Snippet** на каждые 5 минут (`*/5 * * * *`) с запросом ниже. Проверьте успешный запуск в истории Cron и ответ функции в её логах. [Планирование Edge Functions](https://supabase.com/docs/guides/functions/schedule-functions)

   ```sql
   select net.http_post(
     url := 'https://cwnwdtcylqithlatbesx.supabase.co/functions/v1/wardrobe-photo-cleanup',
     headers := jsonb_build_object(
       'Authorization', 'Bearer ' || (
         select decrypted_secret from vault.decrypted_secrets where name = 'wardrobe_cleanup_token'
       )
     )
   );
   ```

## Настройка входа через Google

1. В Supabase откройте **Authentication → Sign In / Providers → Google** и скопируйте **Callback URL (for OAuth)**. Для проекта из `.env.example` это `https://cwnwdtcylqithlatbesx.supabase.co/auth/v1/callback`. Используйте URL, показанный в Dashboard вашего проекта. [Инструкция Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
2. В Google Cloud откройте **Google Auth Platform**. В **Branding** укажите название «Мой гардероб», email поддержки и контактный email. В **Audience** выберите **External**, если входите с личного аккаунта Google. Для учебной проверки можно оставить **Testing** и добавить проверяющий аккаунт в **Test users**. В **Data Access** проверьте базовые разрешения `openid`, `userinfo.email` и `userinfo.profile`. [Настройка аудитории Google](https://support.google.com/cloud/answer/15549945)
3. В **Clients → Create client** выберите **Web application**. Для локальной проверки добавьте `http://127.0.0.1:5173` в **Authorized JavaScript origins**. В **Authorized redirect URIs** вставьте callback Supabase из шага 1.
4. В Supabase вернитесь в настройки провайдера **Google**. Введите **Client ID** и **Client Secret (for OAuth)** из Google Cloud, включите **Enable Sign in with Google** и сохраните. Client Secret хранится в настройках Supabase. В `.env.local` достаточно URL проекта и publishable key.
5. В **Authentication → URL Configuration → Redirect URLs** добавьте оба адреса целиком, с завершающим слешем. Приложение строит `redirectTo` из адреса сайта и базового пути Vite. [Адреса возврата Supabase](https://supabase.com/docs/guides/auth/redirect-urls)

   - `http://127.0.0.1:5173/`
   - `https://og-tazik.github.io/My-wardrobe/`

   Для проекта, который используется только локально, локальный адрес можно также указать как **Site URL**.

### Проверка входа на GitHub Pages

1. После успешного запуска workflow откройте [опубликованное приложение](https://og-tazik.github.io/My-wardrobe/). Из гостевого режима нажмите «Войти через Google» и в той же вкладке выберите учебный Google-аккаунт, у которого в Supabase уже есть личная вещь и сохранённый образ. Если приложение Google в режиме **Testing**, добавьте этот адрес в **Audience → Test users**.
2. После выбора аккаунта браузер должен вернуться на `/My-wardrobe/` без параметров OAuth. В «Гардеробе» проверьте почту профиля, личную вещь и её фото, затем откройте «Образы → Избранное» и найдите сохранённый образ.
3. Обновите ту же вкладку. Почта профиля, личная вещь и избранное должны остаться доступны. Нажмите «Выйти» и проверьте возврат к девяти демовещам и гостевому экрану «Избранное».
4. Отдельно войдите по email и паролю. Для сравнения данных используйте подтверждённый аккаунт Supabase с тем же адресом. Если у него ещё нет пароля, задайте его для существующего аккаунта, чтобы сохранить UUID и данные. Проверьте ту же вещь и избранное, обновите вкладку и выйдите.

### Проверка Google локально

1. Запустите `npm run dev -- --port 5173 --strictPort` и откройте [http://127.0.0.1:5173/](http://127.0.0.1:5173/) в браузере. Для проверки собранной версии на том же адресе остановите dev-сервер и запустите `npm run preview -- --port 5173 --strictPort`.
2. Выйдите из текущего аккаунта. Откройте «Войти», нажмите «Войти через Google» и выберите аккаунт в той же вкладке. После возврата должны открыться «Гардероб» и данные выбранного аккаунта, его почта должна появиться рядом с «Выйти».
3. Чтобы проверить доступ к уже сохранённым вещам и избранному, выберите Google-аккаунт с тем же адресом, что у подтверждённого пользователя Supabase. Supabase связывает такие способы входа с одним UUID. Сверьте UUID и провайдеры в **Authentication → Users**. Другой адрес Google может создать отдельный профиль со стартовым набором, если в проекте разрешены новые пользователи. [Связывание аккаунтов Supabase](https://supabase.com/docs/guides/auth/auth-identity-linking)
4. Обновите страницу и проверьте, что сеанс сохранился. Нажмите «Выйти» и убедитесь, что снова виден демогардероб. Войдите по email и паролю, затем выйдите и проверьте, что после отмены входа через Google можно открыть диалог снова.

## Ручная проверка

1. Откройте приложение гостем. В гардеробе девять демовещей и работает подбор. В гостевом «Избранном» одна кнопка входа. Попробуйте сохранить образ, введите неверный пароль аккаунта **A**, затем верный. Образ сохраняется, если его вещи есть в аккаунте. Проверьте восстановление сеанса после обновления вкладки.
2. Под **A** добавьте вещь с фото. Перед первой отправкой включите Offline в DevTools. После сообщения об ошибке проверьте, что название, категория, цвет и предпросмотр остались в форме. Верните сеть и повторите сохранение. Должна появиться одна вещь. Войдите под **A** во втором браузере и проверьте фото и избранное.
3. В отдельном окне войдите под **B**. Личной вещи **A** и его избранного там нет. Добавьте собственную вещь и убедитесь, что она не появилась у **A**. Под **A** сохраните образ с личной вещью, затем удалите её. Проверьте предупреждение, исчезновение образа после удаления и отсутствие файла в Storage после успешного запуска Cron.
4. Для проверки правил напрямую до удаления вещи откройте Console в браузере под **B** на Vite dev-адресе. В примере замените `idA` и `itemA` на UUID владельца и личной вещи **A**. Возьмите их из ответа `wardrobe_load` в DevTools → Network у **A**.

   ```js
   const {supabase} = await import('/src/supabase.js');
   const idA = 'UUID аккаунта A';
   const itemA = 'UUID личной вещи A';
   await supabase.from('wardrobe_items').select('item_id').eq('user_id', idA);
   await supabase.from('favorite_outfits').select('top_id').eq('user_id', idA);
   await supabase.from('wardrobe_items').delete().eq('user_id', idA).eq('item_id', itemA);
   await supabase.storage.from('wardrobe-photos').download(`${idA}/${itemA}.jpg`);
   ```

   Два чтения вернут пустые списки, удаление и скачивание завершатся ошибкой. После выхода повторите запросы гостем. Доступ к личным записям и фото должен быть закрыт.
