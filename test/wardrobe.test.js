import assert from 'node:assert/strict';
import {after, before, mock, test} from 'node:test';
import {createServer} from 'vite';

const stubId = 'virtual:test-supabase';
let vite;
let supabase;
let combinations;
let addCloudItem;

before(async () => {
  // Load the Vite source modules with a local Supabase stub and no application environment.
  vite = await createServer({
    configFile: false,
    envFile: false,
    envPrefix: 'WARDROBE_TEST_',
    server: {middlewareMode: true, watch: null, ws: false},
    optimizeDeps: {noDiscovery: true, include: []},
    resolve: {alias: {'./supabase': stubId}},
    plugins: [{
      name: 'test-supabase',
      resolveId(id) {
        if (id === stubId) return `\0${stubId}`;
      },
      load(id) {
        if (id === `\0${stubId}`) return 'export const supabase = {};';
      },
    }],
  });
  ({supabase} = await vite.ssrLoadModule(stubId));
  ({combinations} = await vite.ssrLoadModule('/src/wardrobe.js'));
  ({addCloudItem} = await vite.ssrLoadModule('/src/cloud-wardrobe.js'));
});

after(async () => {
  await vite?.close();
});

test('подбор возвращает только уникальные тройки с совместимыми цветами', () => {
  const neutralColors = ['white', 'black', 'gray', 'beige', 'navy'];
  const items = [
    {id: 'red-shoes', category: 'shoes', color: 'red'},
    {id: 'red-bottom', category: 'bottom', color: 'red'},
    ...neutralColors.map(color => ({id: `${color}-top`, category: 'top', color})),
    {id: 'red-top', category: 'top', color: 'red'},
    {id: 'green-top', category: 'top', color: 'green'},
    {id: 'black-shoes', category: 'shoes', color: 'black'},
    {id: 'gray-bottom', category: 'bottom', color: 'gray'},
  ];

  const expected = [...neutralColors, 'red'].flatMap(color => [
    [`${color}-top`, 'red-bottom', 'red-shoes'],
    [`${color}-top`, 'red-bottom', 'black-shoes'],
    [`${color}-top`, 'gray-bottom', 'red-shoes'],
    [`${color}-top`, 'gray-bottom', 'black-shoes'],
  ]);
  expected.push(['green-top', 'gray-bottom', 'black-shoes']);

  assert.deepEqual(combinations(items).sort(), expected.sort());
});

test('подбор возвращает пустой список, когда собрать образ невозможно', () => {
  const top = {id: 'red-top', category: 'top', color: 'red'};
  const bottom = {id: 'gray-bottom', category: 'bottom', color: 'gray'};
  const shoes = {id: 'green-shoes', category: 'shoes', color: 'green'};

  assert.deepEqual(combinations([]), [], 'пустой гардероб');
  assert.deepEqual(combinations([top, bottom]), [], 'нет обуви');
  assert.deepEqual(combinations([top, bottom, shoes]), [], 'два разных акцентных цвета');
});

const userId = '11111111-1111-4111-8111-111111111111';
const item = {
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Футболка',
  category: 'top',
  color: 'white',
  image: 'data:image/jpeg;base64,/9j/2Q==',
};
const photoPath = `${userId}/${item.id}.jpg`;
const reserveArgs = ['wardrobe_reserve_photos', {p_ids: [item.id]}];
const addArgs = ['wardrobe_add_item', {
  p_id: item.id,
  p_name: item.name,
  p_category: item.category,
  p_color: item.color,
}];
const savedWardrobe = {
  items: [{item_id: item.id, name: item.name, category: item.category, color: item.color, photo_path: photoPath}],
  favorites: [],
};

function stubCloud() {
  const reserve = mock.fn(() => ({data: [photoPath]}));
  const finalize = mock.fn(() => ({data: savedWardrobe}));
  const bucket = {
    upload: mock.fn(() => ({error: null})),
    info: mock.fn(() => ({error: null})),
  };
  const handlers = {wardrobe_reserve_photos: reserve, wardrobe_add_item: finalize};
  const rpc = mock.fn((name, parameters) => {
    assert.ok(Object.hasOwn(handlers, name), `unexpected RPC: ${name}`);
    return handlers[name](parameters);
  });
  supabase.rpc = rpc;
  supabase.storage = {
    from(name) {
      assert.equal(name, 'wardrobe-photos');
      return bucket;
    },
  };
  return {reserve, finalize, bucket, rpc};
}

test('сохранение завершается, если Storage принял JPEG, но ответ потерялся', async () => {
  const {bucket, rpc} = stubCloud();
  bucket.upload.mock.mockImplementationOnce(() => ({error: new Error('Ответ Storage потерян')}));

  const result = await addCloudItem(userId, item);

  assert.deepEqual(result.items.map(({id, photoPath}) => ({id, photoPath})), [{id: item.id, photoPath}]);
  assert.deepEqual(rpc.mock.calls.map(call => call.arguments), [reserveArgs, addArgs]);
  assert.deepEqual(bucket.info.mock.calls.map(call => call.arguments), [[photoPath]]);
  assert.equal(bucket.upload.mock.callCount(), 1);
  const [path, photo, options] = bucket.upload.mock.calls[0].arguments;
  assert.equal(path, photoPath);
  assert.equal(photo.type, 'image/jpeg');
  assert.deepEqual(options, {contentType: 'image/jpeg'});
});

test('повтор с тем же ID возвращает сохранённую вещь без повторной загрузки JPEG', async () => {
  const {reserve, finalize, bucket, rpc} = stubCloud();
  const lostReply = new Error('Ответ RPC потерян после записи');
  finalize.mock.mockImplementationOnce(() => ({error: lostReply}));

  await assert.rejects(addCloudItem(userId, item), error => error === lostReply);

  reserve.mock.mockImplementationOnce(() => ({data: []}));
  const retried = await addCloudItem(userId, item);

  assert.deepEqual(retried.items.map(({id, photoPath}) => ({id, photoPath})), [{id: item.id, photoPath}]);
  assert.deepEqual(rpc.mock.calls.map(call => call.arguments), [reserveArgs, addArgs, reserveArgs, addArgs]);
  assert.equal(bucket.upload.mock.callCount(), 1);
});

test('клиент не подтверждает сохранение, если JPEG не загрузился', async () => {
  const {bucket, rpc} = stubCloud();
  const uploadError = new Error('Не удалось загрузить JPEG');
  bucket.upload.mock.mockImplementationOnce(() => ({error: uploadError}));
  bucket.info.mock.mockImplementationOnce(() => ({error: new Error('Файл не найден')}));

  await assert.rejects(addCloudItem(userId, item), error => error === uploadError);

  assert.deepEqual(bucket.info.mock.calls.map(call => call.arguments), [[photoPath]]);
  assert.deepEqual(rpc.mock.calls.map(call => call.arguments), [reserveArgs]);
});
