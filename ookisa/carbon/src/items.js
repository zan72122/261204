// 29 Everyday, Living, Vehicle & Monumental Items for "おおきさくらべ"
// Strictly zero grotesque/parasite depictions. Real-world dimensions in meters.

export const CATEGORIES = [
  { id: 'all', color: '#ffd166', accent: '#f4a261' },
  { id: 'tiny_food', color: '#ff758f', accent: '#ff4d6d' },
  { id: 'living', color: '#7ae582', accent: '#2ec4b6' },
  { id: 'daily_ride', color: '#4ea8de', accent: '#4361ee' },
  { id: 'giant', color: '#b5838d', accent: '#7209b7' }
];

export const ITEMS = [
  {
    id: 'rice',
    kana: 'おこめ',
    category: 'tiny_food',
    height: 0.005,
    width: 0.007,
    depth: 0.0035,
    mass: 0.000025,
    materialType: 'granular_hard',
    textureTags: ['透光性・サブサーフェススキャタリング', '粉っぽさ'],
    primaryColor: '#fcfaf2',
    secondaryColor: '#efe9d5',
    soundType: 'grain'
  },
  {
    id: 'konpeito',
    kana: 'こんぺいとう',
    category: 'tiny_food',
    height: 0.014,
    width: 0.014,
    depth: 0.014,
    mass: 0.0015,
    materialType: 'crystal_candy',
    textureTags: ['粉っぽさ', '透光性・サブサーフェススキャタリング'],
    primaryColor: '#ff9ebb',
    secondaryColor: '#9bf6ff',
    soundType: 'clink'
  },
  {
    id: 'marble',
    kana: 'ビーだま',
    category: 'tiny_food',
    height: 0.018,
    width: 0.018,
    depth: 0.018,
    mass: 0.006,
    materialType: 'glass_round',
    textureTags: ['屈折', '濡れ感'],
    primaryColor: '#38b6ff',
    secondaryColor: '#ffbe0b',
    soundType: 'clink'
  },
  {
    id: 'strawberry',
    kana: 'いちご',
    category: 'tiny_food',
    height: 0.045,
    width: 0.038,
    depth: 0.038,
    mass: 0.022,
    materialType: 'soft_fruit',
    textureTags: ['濡れ感', '透光性・サブサーフェススキャタリング', '粗さ・ざらつき'],
    primaryColor: '#e61938',
    secondaryColor: '#38b000',
    soundType: 'squish'
  },
  {
    id: 'pudding',
    kana: 'プリン',
    category: 'tiny_food',
    height: 0.075,
    width: 0.092,
    depth: 0.092,
    mass: 0.14,
    materialType: 'jiggly',
    textureTags: ['透光性・サブサーフェススキャタリング', '濡れ感'],
    primaryColor: '#ffd449',
    secondaryColor: '#5c2409',
    soundType: 'jiggle'
  },
  {
    id: 'bubble',
    kana: 'しゃぼんだま',
    category: 'tiny_food',
    height: 0.082,
    width: 0.082,
    depth: 0.082,
    mass: 0.0002,
    materialType: 'bubble',
    textureTags: ['屈折', '透光性・サブサーフェススキャタリング', '濡れ感'],
    primaryColor: '#aee8ff',
    secondaryColor: '#ffafcc',
    soundType: 'bubble'
  },
  {
    id: 'apple',
    kana: 'りんご',
    category: 'tiny_food',
    height: 0.095,
    width: 0.095,
    depth: 0.095,
    mass: 0.28,
    materialType: 'crisp_round',
    textureTags: ['濡れ感', '透光性・サブサーフェススキャタリング'],
    primaryColor: '#d91e36',
    secondaryColor: '#70e000',
    soundType: 'wood_thud'
  },
  {
    id: 'water',
    kana: 'みず',
    category: 'tiny_food',
    height: 0.14,
    width: 0.14,
    depth: 0.14,
    mass: 1.4,
    materialType: 'liquid',
    textureTags: ['濡れ感', '屈折', '透光性・サブサーフェススキャタリング'],
    primaryColor: '#2ec4ff',
    secondaryColor: '#caf0f8',
    soundType: 'splash'
  },
  {
    id: 'pillow',
    kana: 'まくら',
    category: 'daily_ride',
    height: 0.19,
    width: 0.56,
    depth: 0.38,
    mass: 0.85,
    materialType: 'soft_fabric',
    textureTags: ['繊維感', '粉っぽさ'],
    primaryColor: '#fff0f5',
    secondaryColor: '#cdb4db',
    soundType: 'poof'
  },
  {
    id: 'soccer',
    kana: 'ボール',
    category: 'daily_ride',
    height: 0.22,
    width: 0.22,
    depth: 0.22,
    mass: 0.43,
    materialType: 'bouncy',
    textureTags: ['粗さ・ざらつき', '経年変化'],
    primaryColor: '#f8f9fa',
    secondaryColor: '#212529',
    soundType: 'boing'
  },
  {
    id: 'cat',
    kana: 'こねこ',
    category: 'living',
    height: 0.26,
    width: 0.42,
    depth: 0.19,
    mass: 3.2,
    materialType: 'animal_agile',
    textureTags: ['繊維感', '透光性・サブサーフェススキャタリング'],
    primaryColor: '#f4a261',
    secondaryColor: '#fff8f0',
    soundType: 'meow'
  },
  {
    id: 'watermelon',
    kana: 'すいか',
    category: 'tiny_food',
    height: 0.28,
    width: 0.28,
    depth: 0.28,
    mass: 7.5,
    materialType: 'melon_split',
    textureTags: ['濡れ感', '粗さ・ざらつき'],
    primaryColor: '#2b9348',
    secondaryColor: '#ff2a55',
    soundType: 'melon'
  },
  {
    id: 'bunny',
    kana: 'うさぎ',
    category: 'living',
    height: 0.33,
    width: 0.28,
    depth: 0.22,
    mass: 2.1,
    materialType: 'animal_bouncy',
    textureTags: ['繊維感', '透光性・サブサーフェススキャタリング'],
    primaryColor: '#fffcf7',
    secondaryColor: '#ffb3c6',
    soundType: 'boing'
  },
  {
    id: 'dog',
    kana: 'いぬ',
    category: 'living',
    height: 0.62,
    width: 0.92,
    depth: 0.34,
    mass: 28.0,
    materialType: 'animal_friendly',
    textureTags: ['繊維感', '濡れ感'],
    primaryColor: '#e09f3e',
    secondaryColor: '#9e5814',
    soundType: 'bark'
  },
  {
    id: 'snowman',
    kana: 'ゆきだるま',
    category: 'daily_ride',
    height: 0.86,
    width: 0.54,
    depth: 0.54,
    mass: 42.0,
    materialType: 'snow',
    textureTags: ['粉っぽさ', '粗さ・ざらつき', '透光性・サブサーフェススキャタリング'],
    primaryColor: '#f4f9ff',
    secondaryColor: '#e63946',
    soundType: 'poof'
  },
  {
    id: 'bicycle',
    kana: 'じてんしゃ',
    category: 'daily_ride',
    height: 0.98,
    width: 1.55,
    depth: 0.52,
    mass: 14.5,
    materialType: 'wheeled_metal',
    textureTags: ['金属光沢', '粗さ・ざらつき'],
    primaryColor: '#ff595e',
    secondaryColor: '#ced4da',
    soundType: 'bell'
  },
  {
    id: 'girl',
    kana: '女の子',
    category: 'living',
    height: 1.08,
    width: 0.38,
    depth: 0.26,
    mass: 18.5,
    materialType: 'human_child',
    textureTags: ['透光性・サブサーフェススキャタリング', '繊維感'],
    primaryColor: '#ff6b8b',
    secondaryColor: '#ffd166',
    soundType: 'giggle'
  },
  {
    id: 'car',
    kana: 'くるま',
    category: 'daily_ride',
    height: 1.54,
    width: 3.95,
    depth: 1.72,
    mass: 1180.0,
    materialType: 'heavy_vehicle',
    textureTags: ['金属光沢', '濡れ感', '屈折'],
    primaryColor: '#0096c7',
    secondaryColor: '#e0fbfc',
    soundType: 'horn'
  },
  {
    id: 'adult',
    kana: 'おとなの人',
    category: 'living',
    height: 1.72,
    width: 0.52,
    depth: 0.32,
    mass: 68.0,
    materialType: 'human_adult',
    textureTags: ['透光性・サブサーフェススキャタリング', '繊維感'],
    primaryColor: '#3a86ff',
    secondaryColor: '#495057',
    soundType: 'grumpy_puff'
  },
  {
    id: 'vending',
    kana: 'じはんき',
    category: 'daily_ride',
    height: 1.83,
    width: 1.00,
    depth: 0.72,
    mass: 260.0,
    materialType: 'heavy_box',
    textureTags: ['金属光沢', '屈折', '経年変化'],
    primaryColor: '#e5383b',
    secondaryColor: '#ffffff',
    soundType: 'heavy_thud'
  },
  {
    id: 'bus',
    kana: 'バス',
    category: 'daily_ride',
    height: 3.10,
    width: 10.50,
    depth: 2.48,
    mass: 9500.0,
    materialType: 'heavy_vehicle',
    textureTags: ['金属光沢', '屈折', '経年変化'],
    primaryColor: '#2ec4b6',
    secondaryColor: '#fffcf2',
    soundType: 'horn'
  },
  {
    id: 'elephant',
    kana: 'ゾウ',
    category: 'living',
    height: 3.30,
    width: 6.00,
    depth: 2.35,
    mass: 5400.0,
    materialType: 'animal_heavy',
    textureTags: ['粗さ・ざらつき', '経年変化'],
    primaryColor: '#7d8590',
    secondaryColor: '#f4f1de',
    soundType: 'trumpet'
  },
  {
    id: 'whale',
    kana: 'クジラ',
    category: 'living',
    height: 4.50,
    width: 25.00,
    depth: 5.20,
    mass: 130000.0,
    materialType: 'aquatic_giant',
    textureTags: ['濡れ感', '粗さ・ざらつき', '屈折'],
    primaryColor: '#2c5e8a',
    secondaryColor: '#b8d8e8',
    soundType: 'whale'
  },
  {
    id: 'trex',
    kana: 'きょうりゅう',
    category: 'living',
    height: 4.80,
    width: 12.30,
    depth: 3.10,
    mass: 7200.0,
    materialType: 'dino_giant',
    textureTags: ['粗さ・ざらつき', '経年変化'],
    primaryColor: '#588157',
    secondaryColor: '#dad7cd',
    soundType: 'dino'
  },
  {
    id: 'giraffe',
    kana: 'キリン',
    category: 'living',
    height: 5.20,
    width: 2.65,
    depth: 1.15,
    mass: 1100.0,
    materialType: 'animal_tall',
    textureTags: ['繊維感', '粗さ・ざらつき'],
    primaryColor: '#f4a236',
    secondaryColor: '#6f3b16',
    soundType: 'wood_thud'
  },
  {
    id: 'house',
    kana: 'おうち',
    category: 'giant',
    height: 7.20,
    width: 9.00,
    depth: 8.00,
    mass: 38000.0,
    materialType: 'building_wood',
    textureTags: ['粗さ・ざらつき', '経年変化', '屈折'],
    primaryColor: '#f6efe2',
    secondaryColor: '#c85a32',
    soundType: 'heavy_thud'
  },
  {
    id: 'airplane',
    kana: 'ひこうき',
    category: 'giant',
    height: 19.40,
    width: 65.00,
    depth: 60.00,
    mass: 180000.0,
    materialType: 'aero_giant',
    textureTags: ['金属光沢', '濡れ感'],
    primaryColor: '#f8f9fa',
    secondaryColor: '#1d4ed8',
    soundType: 'whoosh'
  },
  {
    id: 'dome',
    kana: '東京ドーム',
    category: 'giant',
    height: 56.00,
    width: 216.00,
    depth: 216.00,
    mass: 12000000.0,
    materialType: 'air_dome',
    textureTags: ['繊維感', '透光性・サブサーフェススキャタリング', '粗さ・ざらつき'],
    primaryColor: '#f4f5f8',
    secondaryColor: '#8d99ae',
    soundType: 'boing'
  },
  {
    id: 'tower',
    kana: '東京タワー',
    category: 'giant',
    height: 333.00,
    width: 88.00,
    depth: 88.00,
    mass: 4000000.0,
    materialType: 'steel_tower',
    textureTags: ['金属光沢', '経年変化'],
    primaryColor: '#eb3b24',
    secondaryColor: '#f8f9fa',
    soundType: 'heavy_thud'
  }
];

export const ITEM_MAP = Object.fromEntries(ITEMS.map((item) => [item.id, item]));

export function getMetricValue(item, perspective) {
  switch (perspective) {
    case 'height':
      return item.height;
    case 'width':
      return item.width;
    case 'area':
      return item.width * item.depth;
    case 'volume':
      return item.height * item.width * item.depth * getShapeFillFactor(item);
    default:
      return item.height;
  }
}

function getShapeFillFactor(item) {
  switch (item.id) {
    case 'marble':
    case 'bubble':
    case 'apple':
    case 'soccer':
    case 'watermelon':
      return 0.524; // Sphere pi/6
    case 'pudding':
    case 'snowman':
      return 0.58;
    case 'tower':
      return 0.18; // Tapered lattice pyramid
    case 'dome':
      return 0.62;
    case 'airplane':
      return 0.14;
    case 'girl':
    case 'adult':
      return 0.42;
    default:
      return 0.55;
  }
}
