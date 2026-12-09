export const categories = {top: 'Верх', bottom: 'Низ', shoes: 'Обувь'};
export const colors = {'white':'Белый', 'black':'Чёрный', 'gray':'Серый', 'beige':'Бежевый', 'navy':'Тёмно-синий', 'blue':'Голубой', 'green':'Зелёный', 'red':'Красный', 'pink':'Розовый', 'yellow':'Жёлтый', 'brown':'Коричневый', 'purple':'Фиолетовый', 'orange':'Оранжевый'};
export const neutral = new Set(['white', 'black', 'gray', 'beige', 'navy']);
export const demoImageUrl = id => `${import.meta.env.BASE_URL}demo/${id}.svg`;
const originalDemo = [
  ['t1','Белая футболка','top','white'], ['t2','Синий свитер','top','navy'], ['t3','Зелёная рубашка','top','green'],
  ['b1','Бежевые брюки','bottom','beige'], ['b2','Чёрные джинсы','bottom','black'], ['b3','Голубые джинсы','bottom','blue'],
  ['s1','Белые кеды','shoes','white'], ['s2','Чёрные ботинки','shoes','black'], ['s3','Серые кроссовки','shoes','gray']
].map(([id,name,category,color]) => ({id,name,category,color,image:demoImageUrl(id)}));
export const demoExpansion = [
  [
    "t4",
    "Чёрная футболка",
    "top",
    "black"
  ],
  [
    "t5",
    "Серая водолазка",
    "top",
    "gray"
  ],
  [
    "t6",
    "Бежевая рубашка",
    "top",
    "beige"
  ],
  [
    "t7",
    "Белое поло",
    "top",
    "white"
  ],
  [
    "t8",
    "Голубая рубашка",
    "top",
    "blue"
  ],
  [
    "t9",
    "Розовый свитшот",
    "top",
    "pink"
  ],
  [
    "t10",
    "Красная футболка",
    "top",
    "red"
  ],
  [
    "t11",
    "Жёлтое поло",
    "top",
    "yellow"
  ],
  [
    "t12",
    "Фиолетовый свитер",
    "top",
    "purple"
  ],
  [
    "t13",
    "Коричневая рубашка",
    "top",
    "brown"
  ],
  [
    "t14",
    "Оранжевая футболка",
    "top",
    "orange"
  ],
  [
    "t15",
    "Тёмно-синее поло",
    "top",
    "navy"
  ],
  [
    "b4",
    "Серые брюки",
    "bottom",
    "gray"
  ],
  [
    "b5",
    "Тёмно-синие джинсы",
    "bottom",
    "navy"
  ],
  [
    "b6",
    "Белые брюки",
    "bottom",
    "white"
  ],
  [
    "b7",
    "Бежевые шорты",
    "bottom",
    "beige"
  ],
  [
    "b8",
    "Чёрная юбка",
    "bottom",
    "black"
  ],
  [
    "b9",
    "Зелёные брюки",
    "bottom",
    "green"
  ],
  [
    "b10",
    "Коричневые чиносы",
    "bottom",
    "brown"
  ],
  [
    "b11",
    "Голубые шорты",
    "bottom",
    "blue"
  ],
  [
    "b12",
    "Розовая юбка",
    "bottom",
    "pink"
  ],
  [
    "b13",
    "Красные брюки",
    "bottom",
    "red"
  ],
  [
    "b14",
    "Серые шорты",
    "bottom",
    "gray"
  ],
  [
    "b15",
    "Бежевая юбка",
    "bottom",
    "beige"
  ],
  [
    "s4",
    "Бежевые кеды",
    "shoes",
    "beige"
  ],
  [
    "s5",
    "Тёмно-синие кроссовки",
    "shoes",
    "navy"
  ],
  [
    "s6",
    "Коричневые ботинки",
    "shoes",
    "brown"
  ],
  [
    "s7",
    "Чёрные лоферы",
    "shoes",
    "black"
  ],
  [
    "s8",
    "Белые кроссовки",
    "shoes",
    "white"
  ],
  [
    "s9",
    "Красные кеды",
    "shoes",
    "red"
  ],
  [
    "s10",
    "Зелёные кроссовки",
    "shoes",
    "green"
  ],
  [
    "s11",
    "Серые лоферы",
    "shoes",
    "gray"
  ],
  [
    "s12",
    "Бежевые ботинки",
    "shoes",
    "beige"
  ],
  [
    "s13",
    "Голубые кеды",
    "shoes",
    "blue"
  ],
  [
    "s14",
    "Розовые кроссовки",
    "shoes",
    "pink"
  ],
  [
    "s15",
    "Тёмно-синие лоферы",
    "shoes",
    "navy"
  ]
].map(([id,name,category,color]) => ({id,name,category,color,image:demoImageUrl(id)}));
export const demo = [...originalDemo, ...demoExpansion];
const starterDemoIds = new Set(['t1', 't2', 't3', 'b1', 'b2', 'b3', 's3', 's6', 's9']);
export const starterDemo = demo.filter(item => starterDemoIds.has(item.id));
const demoIds = new Set(demo.map(item => item.id));
export const isDemoItem = item => demoIds.has(item.id);
export const outfitKey = ids => ids.join('|');
export function combinations(items) {
  const groups = Object.keys(categories).map(c => items.filter(i => i.category === c));
  const result = [];
  for (const top of groups[0]) for (const bottom of groups[1]) for (const shoes of groups[2]) {
    const outfit = [top,bottom,shoes];
    if (new Set(outfit.filter(i => !neutral.has(i.color)).map(i => i.color)).size <= 1) result.push(outfit.map(i => i.id));
  }
  return result;
}
export function shuffledOutfits(items) {
  const all = combinations(items);
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [all[i],all[j]] = [all[j],all[i]]; }
  return all;
}
export async function resizePhoto(file) {
  if (!file || !file.type.startsWith('image/')) throw new Error('Выберите файл изображения.');
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve,reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = () => reject(new Error('Не удалось открыть фото. Попробуйте JPEG, PNG или WebP.')); img.src = url; });
    const scale = Math.min(1,1200 / Math.max(image.width,image.height));
    const canvas = document.createElement('canvas'); canvas.width = Math.max(1,Math.round(image.width*scale)); canvas.height = Math.max(1,Math.round(image.height*scale));
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0,0,canvas.width,canvas.height); ctx.drawImage(image,0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/jpeg',0.85);
  } finally { URL.revokeObjectURL(url); }
}
