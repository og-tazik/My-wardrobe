import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {expect, test} from '@playwright/test';

const photoFile = fileURLToPath(new URL('../public/demo/t1.svg', import.meta.url));

async function fillCredential(field, value) {
  // Playwright includes typed text in action titles and fill values in error logs.
  await field.evaluate((input, text) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, text);
    input.dispatchEvent(new Event('input', {bubbles: true}));
  }, value);
}

async function expectLoadedPhoto(photo) {
  await expect(photo).toBeVisible();
  await expect.poll(() => photo.evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
}

async function deleteItem(page, itemName) {
  const confirmation = page.waitForEvent('dialog', {timeout: 10_000}).then(async dialog => {
    const message = dialog.message();
    if (dialog.type() === 'confirm' && message.startsWith(`Удалить «${itemName}»?`)) {
      await dialog.accept();
    } else {
      await dialog.dismiss();
    }
    return message;
  });
  const [message] = await Promise.all([
    confirmation,
    page.getByRole('button', {name: `Удалить ${itemName}`, exact: true}).click(),
  ]);
  expect(message).toContain(`Удалить «${itemName}»?`);
  await expect(page.getByText('Вещь удалена.', {exact: true})).toBeVisible();
  return message;
}

test('Гардероб: вход, вещь, образ, избранное и удаление', async ({page, baseURL}, testInfo) => {
  const {SMOKE_TEST_EMAIL: email, SMOKE_TEST_PASSWORD: password} = process.env;
  const itemName = `Smoke — белая футболка ${randomUUID().slice(0, 8)}`;
  const button = name => page.getByRole('button', {name, exact: typeof name === 'string'});
  const wardrobe = button(/^Гардероб \d+$/);
  const favorites = button(/^Избранное \d+$/);
  const itemHeading = page.getByRole('heading', {name: itemName, exact: true});
  const itemCard = page.getByRole('article').filter({has: itemHeading});
  const outfitCard = page.getByRole('article').filter({has: page.getByText(itemName, {exact: true})});
  const addDialog = page.getByRole('dialog', {name: 'Новая вещь'});
  let cleanupNeeded = false;

  await test.step('Войти по паролю и вернуться к добавлению вещи', async () => {
    if (!email || !password) throw new Error('Задайте SMOKE_TEST_EMAIL и SMOKE_TEST_PASSWORD для тестового аккаунта.');
    await page.goto(baseURL);
    await wardrobe.click();
    await page.getByRole('main').getByRole('button', {name: 'Добавить вещь', exact: true}).last().click();
    const login = page.getByRole('dialog', {name: 'Вход'});
    await expect(login).toBeVisible();
    await fillCredential(login.getByLabel('Почта'), email);
    await fillCredential(login.getByLabel('Пароль'), password);
    await login.getByRole('button', {name: 'Войти', exact: true}).click();
    await expect(login).toBeHidden();
    await expect(addDialog).toBeVisible();
  });

  try {
    await test.step('Добавить вещь и увидеть карточку с фото', async () => {
      await addDialog.locator('input[type=file]').setInputFiles(photoFile);
      await expectLoadedPhoto(addDialog.getByRole('img', {name: 'Предпросмотр вещи'}));
      await addDialog.getByLabel('Название').fill(itemName);
      await addDialog.getByLabel('Категория').selectOption({label: 'Верх'});
      await addDialog.getByLabel('Основной цвет').selectOption({label: 'Белый'});
      cleanupNeeded = true;
      await addDialog.getByRole('button', {name: 'Добавить', exact: true}).click();
      await expect(addDialog).toBeHidden();
      await expect(page.getByText('Вещь сохранена.', {exact: true})).toBeVisible();
      await expect(itemCard.getByText('Верх · Белый', {exact: true})).toBeVisible();
      await expectLoadedPhoto(itemCard.getByRole('img', {name: itemName, exact: true}));
    });

    await test.step('Найти комплект с новой вещью и сохранить в избранное', async () => {
      await button('Образы').click();
      await expect(button('Собрать образы'), 'В тестовом гардеробе нужны верх, низ и обувь').toBeVisible();
      await button('Собрать образы').click();
      const pagination = page.getByRole('navigation', {name: 'Страницы подбора'});
      const range = pagination.getByText(/\d+ из \d+$/);
      const next = pagination.getByRole('button', {name: 'Далее'});
      await expect(range, 'Нужен совместимый комплект из верха, низа и обуви').toBeVisible();
      while (!(await outfitCard.count()) && await next.isEnabled()) {
        const previous = await range.innerText();
        await next.click();
        await expect(range).not.toHaveText(previous);
      }
      const outfit = outfitCard.first();
      await expect(outfit, 'Подбор должен включать комплект с тестовой вещью').toBeVisible();
      await expect(outfit.getByText('Низ', {exact: true})).toBeVisible();
      await expect(outfit.getByText('Обувь', {exact: true})).toBeVisible();
      await outfit.getByRole('button', {name: 'Сохранить образ'}).click();
      await expect(outfit.getByRole('button', {name: 'Убрать из избранного'})).toBeVisible();
      await favorites.click();
      await expect(outfitCard).toBeVisible();
    });

    await test.step('Обновить вкладку и проверить сеанс, фото и избранное', async () => {
      await page.reload();
      await expect(button('Выйти')).toBeVisible();
      await favorites.click();
      await expect(outfitCard.getByRole('button', {name: 'Убрать из избранного'})).toBeVisible();
      await wardrobe.click();
      await expectLoadedPhoto(itemCard.getByRole('img', {name: itemName, exact: true}));
    });

    await test.step('Удалить вещь и проверить исчезновение комплекта после обновления', async () => {
      const warning = await deleteItem(page, itemName);
      cleanupNeeded = false;
      expect(warning).toContain('Из избранного также будут удалены комплекты с этой вещью (1).');
      await expect(itemHeading).toHaveCount(0);
      await button('Образы').click();
      await favorites.click();
      await expect(outfitCard).toHaveCount(0);

      await page.reload();
      await expect(button('Выйти')).toBeVisible();
      await favorites.click();
      await expect(outfitCard).toHaveCount(0);
      await wardrobe.click();
      await expect(itemHeading).toHaveCount(0);
    });
  } finally {
    if (cleanupNeeded) {
      try {
        await test.step('Убрать тестовую вещь после сбоя', async () => {
          await page.reload();
          await expect(button('Выйти')).toBeVisible();
          await wardrobe.click();
          if (await itemCard.count()) await deleteItem(page, itemName);
        }, {timeout: 12_000});
      } catch {
        testInfo.annotations.push({type: 'Очистка', description: `Проверьте, осталась ли вещь «${itemName}».`});
      }
    }
  }
});
