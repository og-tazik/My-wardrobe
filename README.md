# Мой гардероб

Приложение на React + Vite с гостевым демонабором, входом по email и паролю и личным гардеробом в Supabase. [Архитектура](ARCHITECTURE.md) · [Согласованный план](docs/plans/SUPABASE_INTEGRATION_PLAN_2026-12-01.md)

## Запуск

Скопируйте `.env.example` в `.env.local` и заполните `VITE_SUPABASE_URL` и `VITE_SUPABASE_PUBLISHABLE_KEY`. Значения доступны в **Connect** проекта Supabase. Локальный файл исключён из Git.

```sh
npm install
npm run dev -- --port 5173 --strictPort
```

Для собранной версии используйте `npm run build` и `npm run preview`.

## Настройка Supabase Dashboard

1. В **SQL Editor → New query** вставьте и один раз выполните [миграцию гардероба](supabase/migrations/20261201000100_wardrobe.sql). Она создаёт таблицы, ограничения, RPC, политики доступа и закрытый bucket.
2. В **Authentication → Sign In / Providers** включите Email. В **Authentication → Users → Add user** создайте учебные аккаунты с паролем и включите **Auto Confirm User**. Самостоятельная регистрация и сброс пароля пока не предусмотрены.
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
