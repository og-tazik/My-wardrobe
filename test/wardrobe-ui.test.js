import assert from 'node:assert/strict';
import {after, afterEach, before, test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {Window} from 'happy-dom';
import {act} from 'react';
import {createServer} from 'vite';

const fixtureId = 'virtual:test-wardrobe-ui';
const profile = {id: 'test-profile', email: 'wardrobe@example.test'};
let window;
let vite;
let fixture;
let restoreMotion;
let mountCount = 0;

const fixtureSource = `
  import {createRoot as createReactRoot} from 'react-dom/client';
  export * from '/src/wardrobe.js';

  export const fixture = {};
  export function createRoot(container) {
    fixture.root = createReactRoot(container);
    return fixture.root;
  }

  export const supabase = { auth: {
    getSession: async () => ({data: {session: fixture.user ? {user: fixture.user} : null}}),
    onAuthStateChange(listener) {
      fixture.authChange = listener;
      return {data: {subscription: {unsubscribe() { fixture.authChange = null; }}}};
    },
    signInWithPassword: credentials => fixture.api.signIn(credentials),
    async signOut() {
      fixture.authChange('SIGNED_OUT');
      return {error: null};
    },
  } };
  export const takeGoogleCallback = () => null;
  export const loadWardrobe = async () => fixture.wardrobe;
  export const addCloudItem = (...args) => fixture.api.save(...args);
  export const resizePhoto = file => fixture.api.resizePhoto(file);
  export const downloadPhoto = (...args) => fixture.api.downloadPhoto(...args);
  export const removeCloudItem = id => fixture.api.remove(id);
  export const setFavorite = (...args) => fixture.api.setFavorite(...args);
  export function startGoogleLogin() { throw new Error('Unexpected Google login in UI test'); }
`;

const previousGlobals = new Map();

before(async () => {
  window = new Window({url: 'http://wardrobe.example.test/'});
  // Use Motion's JavaScript fallback and supply the browser's default pointer-events value.
  delete window.Element.prototype.animate;
  window.document.head.innerHTML = '<style>* { pointer-events: auto; }</style>';
  const domGlobals = {
    window,
    document: window.document,
    CustomEvent: window.CustomEvent,
    Element: window.Element,
    FormData: window.FormData,
    HTMLElement: window.HTMLElement,
    MutationObserver: window.MutationObserver,
    Node: window.Node,
    NodeFilter: window.NodeFilter,
    cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: window.requestAnimationFrame.bind(window),
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  for (const [name, value] of Object.entries(domGlobals)) {
    previousGlobals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, {value, configurable: true, writable: true});
  }
  const {MotionGlobalConfig} = await import('motion/react');
  // These DOM tests cover the actions and results, without animated portal exits.
  const originalSkipAnimations = MotionGlobalConfig.skipAnimations;
  MotionGlobalConfig.skipAnimations = true;
  restoreMotion = () => { MotionGlobalConfig.skipAnimations = originalSkipAnimations; };
  vite = await createServer({
    configFile: false,
    envFile: false,
    envPrefix: 'WARDROBE_TEST_',
    server: {middlewareMode: true, watch: null, ws: false},
    optimizeDeps: {noDiscovery: true, include: []},
    resolve: {alias: {'@': fileURLToPath(new URL('../src', import.meta.url))}},
    plugins: [{
      name: 'test-wardrobe-ui',
      enforce: 'pre',
      resolveId(id, importer) {
        if (id === fixtureId || id === './supabase' || id === './cloud-wardrobe') return `\0${fixtureId}`;
        if (importer?.split('?')[0].endsWith('/src/main.jsx') && (id === 'react-dom/client' || id === './wardrobe')) {
          return `\0${fixtureId}`;
        }
      },
      load(id) {
        if (id === `\0${fixtureId}`) return fixtureSource;
      },
    }],
  });
  ({fixture} = await vite.ssrLoadModule(fixtureId));
});

afterEach(async () => {
  const root = fixture?.root;
  if (root) {
    fixture.root = null;
    // Let Motion finish portal exits before the next test reuses this document.
    await act(async () => window.happyDOM.waitUntilComplete());
    await act(async () => root.unmount());
    await act(async () => window.happyDOM.waitUntilComplete());
  }
});

after(async () => {
  try {
    await vite?.close();
    await window?.happyDOM.close();
  } finally {
    restoreMotion?.();
    for (const [name, descriptor] of previousGlobals) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  }
});

async function mountWardrobe(items, {favorites = [], user = profile, ...api} = {}) {
  Object.assign(fixture, {wardrobe: {items, favorites}, user, api});
  window.document.body.innerHTML = '<div id="root"></div>';
  // The regular entry point mounts on import. Give each test a fresh module instance.
  await act(async () => { await vite.ssrLoadModule(`/src/main.jsx?case=${++mountCount}`); });
}

function button(name, scope = window.document) {
  const control = [...scope.querySelectorAll('button')].find(button => button.textContent.trim() === name);
  assert.ok(control, `Кнопка «${name}» доступна в DOM`);
  return control;
}

async function click(name, scope) {
  await act(async () => button(name, scope).click());
}

async function choosePhoto(form, name) {
  const input = form.querySelector('input[type="file"]');
  input.files.push(new window.File(['test image'], name, {type: 'image/png'}));
  await act(async () => input.dispatchEvent(new window.Event('change', {bubbles: true})));
}

test('форма сохраняет поля, предпросмотр и ID после ошибки записи', async t => {
  const image = 'data:image/jpeg;base64,/9j/2Q==';
  const save = t.mock.fn(async (_profileId, item) => ({items: [item], favorites: []}));
  save.mock.mockImplementationOnce(async () => { throw new Error('Сеть недоступна'); });

  await mountWardrobe([], {save, resizePhoto: async () => image});
  await click('Гардероб 0');
  await click('Добавить вещь');
  const form = window.document.querySelector('[role="dialog"] form');
  assert.ok(form, 'Форма добавления открылась');
  const name = form.elements.namedItem('name');
  const category = form.elements.namedItem('category');
  const color = form.elements.namedItem('color');
  name.value = 'Льняная рубашка';
  category.value = 'top';
  color.value = 'white';
  await choosePhoto(form, 'shirt.png');

  await click('Добавить', form);

  assert.equal(save.mock.callCount(), 1);
  assert.ok(form.isConnected, 'Форма осталась открыта');
  assert.equal(form.hasAttribute('inert'), false);
  assert.match(form.querySelector('[role="alert"]')?.textContent ?? '', /Не удалось сохранить вещь/);
  assert.equal(name.value, 'Льняная рубашка');
  assert.equal(category.value, 'top');
  assert.equal(color.value, 'white');
  assert.equal(form.querySelector('img[alt="Предпросмотр вещи"]').getAttribute('src'), image);
  assert.equal(button('Добавить', form).disabled, false);

  const [profileId, firstItem] = save.mock.calls[0].arguments;
  assert.equal(profileId, profile.id);
  assert.match(firstItem.id, /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i);
  assert.deepEqual(firstItem, {id: firstItem.id, name: 'Льняная рубашка', category: 'top', color: 'white', image});

  await click('Добавить', form);

  assert.equal(save.mock.callCount(), 2);
  assert.deepEqual(save.mock.calls[1].arguments, [profileId, firstItem]);
  assert.equal(window.document.querySelector('[role="dialog"] form:not([inert])'), null);
  assert.match(window.document.querySelector('main [role="status"]').textContent, /Вещь сохранена/);
  assert.equal(window.document.querySelector('main .item-card h3').textContent, 'Льняная рубашка');
});

test('ошибка серверной квоты показывает пользователю ограничения фото', async t => {
  const image = 'data:image/jpeg;base64,/9j/2Q==';
  const quotaError = Object.assign(new Error('WARDROBE_PHOTO_LIMIT: maximum reached'), {code: 'P0001'});
  const save = t.mock.fn(async () => { throw quotaError; });

  await mountWardrobe([], {save, resizePhoto: async () => image});
  await click('Гардероб 0');
  await click('Добавить вещь');
  const form = window.document.querySelector('[role="dialog"] form');
  form.elements.namedItem('name').value = 'Тестовая рубашка';
  form.elements.namedItem('category').value = 'top';
  form.elements.namedItem('color').value = 'white';
  await choosePhoto(form, 'shirt.png');
  await click('Добавить', form);

  assert.match(form.querySelector('[role="alert"]')?.textContent ?? '', /не больше 50 личных фото/);
  assert.match(form.querySelector('[role="alert"]')?.textContent ?? '', /не больше 3/);
  assert.equal(form.isConnected, true);
  assert.equal(button('Добавить', form).disabled, false);
  assert.equal(save.mock.callCount(), 1);
});

function wardrobeWithOutfits(count) {
  return [
    ...Array.from({length: count}, (_, index) => ({id: `top-${index + 1}`, name: `Верх ${index + 1}`, category: 'top', color: 'white'})),
    {id: 'bottom', name: 'Брюки', category: 'bottom', color: 'gray'},
    {id: 'shoes', name: 'Кеды', category: 'shoes', color: 'black'},
  ];
}

function currentPage(label, backDisabled, nextDisabled) {
  const group = window.document.querySelector(`[aria-label="Образы ${label}"]`);
  const navigation = window.document.querySelector('nav[aria-label="Страницы подбора"]');
  assert.ok(group, `Показана страница «${label}»`);
  assert.equal(navigation.querySelector('span').textContent, label);
  assert.equal(button('Назад', navigation).disabled, backDisabled);
  assert.equal(button('Далее', navigation).disabled, nextDisabled);
  return [...group.querySelectorAll('[role="article"]:not([inert])')].map(card => ({
    title: card.querySelector('h3').textContent,
    items: [...card.querySelectorAll('.outfit-items p')].map(name => name.textContent),
  }));
}

test('три образа занимают одну полную страницу', async () => {
  await mountWardrobe(wardrobeWithOutfits(3));
  await click('Собрать образы');

  const page = currentPage('1–3 из 3', true, true);
  assert.deepEqual(page.map(card => card.title), ['Образ 1', 'Образ 2', 'Образ 3']);
  assert.deepEqual(page.map(card => card.items[0]).sort(), ['Верх 1', 'Верх 2', 'Верх 3']);
});

test('четыре образа делятся на две страницы, возврат сохраняет порядок', async () => {
  await mountWardrobe(wardrobeWithOutfits(4));
  await click('Собрать образы');
  const first = currentPage('1–3 из 4', true, false);
  assert.deepEqual(first.map(card => card.title), ['Образ 1', 'Образ 2', 'Образ 3']);

  await click('Далее');
  const last = currentPage('4 из 4', false, true);
  assert.deepEqual(last.map(card => card.title), ['Образ 4']);
  assert.deepEqual([...first, ...last].map(card => card.items[0]).sort(), ['Верх 1', 'Верх 2', 'Верх 3', 'Верх 4']);

  await click('Назад');
  assert.deepEqual(currentPage('1–3 из 4', true, false), first);
});

test('запоздавший ответ избранного после выхода не возвращает личные данные', async t => {
  const items = wardrobeWithOutfits(1);
  items[0].name = 'Личная рубашка';
  const outfit = items.map(item => item.id);
  const {promise, resolve} = Promise.withResolvers();
  const setFavorite = t.mock.fn(() => promise);

  await mountWardrobe(items, {setFavorite});
  await click('Собрать образы');
  assert.match(window.document.querySelector('main').textContent, /Личная рубашка/);
  await click('Сохранить образ');
  assert.equal(setFavorite.mock.callCount(), 1);
  assert.deepEqual(setFavorite.mock.calls[0].arguments, [outfit, true]);

  await act(async () => fixture.authChange('SIGNED_OUT'));
  await click('Гардероб 9');
  assert.doesNotMatch(window.document.querySelector('main').textContent, /Личная рубашка/);

  await act(async () => resolve({items, favorites: [outfit]}));

  assert.equal(window.document.querySelectorAll('.wardrobe-grid [role="article"]:not([inert])').length, 9);
  assert.doesNotMatch(window.document.querySelector('main').textContent, /Личная рубашка/);
  await click('Образы');
  await click('Избранное 0');
  assert.match(window.document.querySelector('main').textContent, /Войдите, чтобы открыть избранное/);
});

async function submitPassword(password) {
  const form = window.document.querySelector('#auth-email')?.closest('form');
  assert.ok(form, 'Форма входа открылась');
  const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  await act(async () => {
    for (const [selector, value] of [['#auth-email', profile.email], ['#auth-password', password]]) {
      const input = form.querySelector(selector);
      setValue.call(input, value);
      input.dispatchEvent(new window.Event('input', {bubbles: true}));
    }
  });
  await click('Войти', form);
}

async function openLoginFromOutfit() {
  await click('Собрать образы');
  const save = button('Сохранить образ');
  const names = [...save.closest('[role="article"]').querySelectorAll('.outfit-items p')].map(node => node.textContent);
  await act(async () => save.click());
  return names;
}

test('после неверного пароля вход можно повторить и продолжить начатое действие', async t => {
  const {starterDemo} = await vite.ssrLoadModule('/src/wardrobe.js');
  const signIn = t.mock.fn(async () => ({data: {session: {user: profile}}, error: null}));
  signIn.mock.mockImplementationOnce(async () => ({data: {session: null}, error: {status: 400}}));
  const setFavorite = t.mock.fn(async outfit => ({items: starterDemo, favorites: [outfit]}));

  await mountWardrobe(starterDemo, {user: null, signIn, setFavorite});
  await click('Гардероб 9');
  await click('Обувь');
  await click('Добавить вещь', window.document.querySelector('.page-heading'));
  await submitPassword('incorrect-password');

  assert.equal(signIn.mock.callCount(), 1);
  const loginForm = window.document.querySelector('[role="dialog"] form');
  assert.match(loginForm.querySelector('[role="alert"]')?.textContent ?? '', /Неверная почта или пароль/);
  assert.equal(loginForm.querySelector('#auth-email').value, profile.email);
  assert.equal(button('Войти', loginForm).disabled, false);

  await submitPassword('test-password');
  assert.equal(signIn.mock.callCount(), 2);
  const addForm = window.document.querySelector('[role="dialog"] form:not([inert])');
  assert.equal(addForm.elements.namedItem('category').value, 'shoes');
  await click('Отмена', addForm);
  await act(async () => window.happyDOM.waitUntilComplete());
  assert.equal(window.document.querySelector('[role="dialog"]'), null);
  await click('Выйти');
  await click('Образы');
  const names = await openLoginFromOutfit();
  const outfit = names.map(name => starterDemo.find(item => item.name === name).id);
  await submitPassword('test-password');

  assert.equal(signIn.mock.callCount(), 3);
  assert.equal(setFavorite.mock.callCount(), 1);
  assert.deepEqual(setFavorite.mock.calls[0].arguments, [outfit, true]);
  await click('Избранное 1');
  assert.deepEqual([...window.document.querySelectorAll('.outfit-items p')].map(node => node.textContent), names);

  await click('Выйти');
  const [missingItem] = await openLoginFromOutfit();
  fixture.wardrobe = {items: starterDemo.filter(item => item.name !== missingItem), favorites: []};
  await submitPassword('test-password');

  assert.equal(setFavorite.mock.callCount(), 1);
  assert.match(window.document.querySelector('main [role="alert"]')?.textContent ?? '', /В вашем профиле нет всех вещей/);
  assert.ok(button('Избранное 0'));
});

test('отказ записи не меняет состояние и счётчик избранного', async t => {
  const items = wardrobeWithOutfits(2);
  const saved = ['top-1', 'bottom', 'shoes'];
  const unsaved = ['top-2', 'bottom', 'shoes'];
  const setFavorite = t.mock.fn(async () => { throw new Error('Запись недоступна'); });

  await mountWardrobe(items, {favorites: [saved], setFavorite});
  await click('Собрать образы');
  await click('Сохранить образ');
  assert.match(window.document.querySelector('main [role="alert"]')?.textContent ?? '', /Не удалось сохранить изменение/);
  assert.equal(button('Сохранить образ').getAttribute('aria-pressed'), 'false');
  assert.ok(button('Избранное 1'));

  await click('Убрать из избранного');
  assert.match(window.document.querySelector('main [role="alert"]')?.textContent ?? '', /Не удалось сохранить изменение/);
  assert.equal(button('Убрать из избранного').getAttribute('aria-pressed'), 'true');
  assert.ok(button('Избранное 1'));
  assert.deepEqual(setFavorite.mock.calls.map(call => call.arguments), [[unsaved, true], [saved, false]]);

  await click('Избранное 1');
  const outfits = window.document.querySelectorAll('.outfit-card:not([inert])');
  assert.equal(outfits.length, 1);
  assert.deepEqual([...outfits[0].querySelectorAll('.outfit-items p')].map(node => node.textContent), ['Верх 1', 'Брюки', 'Кеды']);
});

test('подбор сохраняет страницу при смене вкладок и сбрасывается после удаления вещи', async t => {
  const items = wardrobeWithOutfits(4);
  const remove = t.mock.fn(async id => ({items: items.filter(item => item.id !== id), favorites: []}));
  const confirm = t.mock.fn(() => true);
  window.confirm = confirm;
  t.after(() => { delete window.confirm; });

  await mountWardrobe(items, {remove});
  await click('Собрать образы');
  await click('Далее');
  const last = currentPage('4 из 4', false, true);
  await click('Избранное 0');
  await click('Подбор');
  assert.deepEqual(currentPage('4 из 4', false, true), last);
  await click('Гардероб 6');
  await click('Образы');
  assert.deepEqual(currentPage('4 из 4', false, true), last);

  await click('Гардероб 6');
  const deleteButton = window.document.querySelector('button[aria-label="Удалить Верх 1"]');
  await act(async () => deleteButton.click());
  assert.match(confirm.mock.calls[0].arguments[0], /Удалить «Верх 1»/);
  assert.equal(remove.mock.callCount(), 1);
  assert.deepEqual(remove.mock.calls[0].arguments, ['top-1']);
  await click('Образы');

  assert.equal(window.document.querySelector('nav[aria-label="Страницы подбора"]'), null);
  await click('Собрать образы');
  const page = currentPage('1–3 из 3', true, true);
  assert.deepEqual(page.map(card => card.items[0]).sort(), ['Верх 2', 'Верх 3', 'Верх 4']);
});

test('пустая категория открывает нужную форму, а ошибки фото сохраняют карточку и предпросмотр', async t => {
  const [top, bottom] = wardrobeWithOutfits(1);
  const photoPath = 'test-profile/top-1.jpg';
  const downloadPhoto = t.mock.fn(async () => { throw new Error('Фото недоступно'); });
  const preview = 'data:image/jpeg;base64,/9j/2Q==';
  const resizePhoto = t.mock.fn(async file => {
    if (file.name === 'broken.png') throw new Error('Не удалось открыть фото');
    return preview;
  });

  await mountWardrobe([{...top, photoPath}, bottom], {downloadPhoto, resizePhoto});
  await click('Гардероб 2');
  const card = window.document.querySelector('img[alt="Фото недоступно: Верх 1"]')?.closest('[role="article"]');
  assert.ok(card, 'Карточка осталась на месте после ошибки загрузки фото');
  assert.equal(card.querySelector('h3').textContent, 'Верх 1');
  assert.equal(button('Удалить', card).disabled, false);
  assert.equal(downloadPhoto.mock.calls[0].arguments[0], photoPath);

  await click('Обувь');
  assert.match(window.document.querySelector('main').textContent, /В категории «Обувь» пока нет вещей/);
  await click('Добавить обувь');
  const form = window.document.querySelector('[role="dialog"] form');
  assert.equal(form.elements.namedItem('category').value, 'shoes');
  await choosePhoto(form, 'shoes.png');
  const previewSource = () => form.querySelector('img[alt="Предпросмотр вещи"]')?.getAttribute('src');
  assert.equal(previewSource(), preview);

  await choosePhoto(form, 'broken.png');

  assert.deepEqual(resizePhoto.mock.calls.map(call => call.arguments[0].name), ['shoes.png', 'broken.png']);
  assert.match(form.querySelector('[role="alert"]')?.textContent ?? '', /Не удалось открыть фото/);
  assert.equal(previewSource(), preview);
});
