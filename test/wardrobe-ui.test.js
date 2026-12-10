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
let mountCount = 0;

const fixtureSource = `
  import {createRoot as createReactRoot} from 'react-dom/client';
  export * from '/src/wardrobe.js';

  const profile = ${JSON.stringify(profile)};
  export const fixture = {};
  export function createRoot(container) {
    fixture.root = createReactRoot(container);
    return fixture.root;
  }

  export const supabase = { auth: {
    getSession: async () => ({data: {session: {user: profile}}}),
    onAuthStateChange: () => ({data: {subscription: {unsubscribe() {}}}}),
  } };
  export const takeGoogleCallback = () => null;
  export const loadWardrobe = async () => fixture.wardrobe;
  export const addCloudItem = (...args) => fixture.save(...args);
  export const resizePhoto = async () => fixture.preview;

  function unexpected() { throw new Error('Unexpected API call in UI test'); }
  export const startGoogleLogin = unexpected;
  export const downloadPhoto = unexpected;
  export const removeCloudItem = unexpected;
  export const setFavorite = unexpected;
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
    await act(async () => root.unmount());
    fixture.root = null;
  }
});

after(async () => {
  try {
    await vite?.close();
    await window?.happyDOM.close();
  } finally {
    for (const [name, descriptor] of previousGlobals) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  }
});

async function mountWardrobe(items, {save, preview} = {}) {
  Object.assign(fixture, {wardrobe: {items, favorites: []}, save, preview});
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

test('форма сохраняет поля, предпросмотр и ID после ошибки записи', async t => {
  const image = 'data:image/jpeg;base64,/9j/2Q==';
  const save = t.mock.fn(async (_profileId, item) => ({items: [item], favorites: []}));
  save.mock.mockImplementationOnce(async () => { throw new Error('Сеть недоступна'); });

  await mountWardrobe([], {save, preview: image});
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
  const photo = form.querySelector('input[type="file"]');
  photo.files.push(new window.File(['test image'], 'shirt.png', {type: 'image/png'}));
  await act(async () => photo.dispatchEvent(new window.Event('change', {bubbles: true})));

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
