import { getMetricValue } from './items.js';

// 6-Axis Dynamic Visual Style Director ("目の前にあるような存在感は必須。その上で…")
// Drives real-time 3D lighting, lens/camera rig, post-process color grading,
// PBR textures, physics/secondary motion weights, and realism staging.

export const SCENE_STYLE_ARCHETYPES = [
  {
    id: 'opening_monument',
    title: 'オープニング見せ場：夕映えの摩天楼と人間タワー',
    triggerDesc: '起動直後60秒以内のデモンストレーション（東京ドーム × おとなの人 等）',
    vocab: {
      light: ['黄金時間帯', '逆光', '体積光', '色温度'],
      camera: ['虫の視点', 'ドローン空撮', '広角', '手持ち感'],
      color: ['シネマティック', '補色', '空気遠近法'],
      texture: ['金属光沢', '透光性・サブサーフェススキャタリング', '繊維感'],
      motion: ['予備動作', '重み', '二次運動', 'フォロースルー'],
      realism: ['シネマティックリアル']
    },
    render: {
      sunColor: '#ffaa5a',
      sunIntensity: 3.1,
      sunAzimuth: -135,
      sunElevation: 19,
      hemiSky: '#7da8e6',
      hemiGround: '#4a3525',
      hemiIntensity: 1.05,
      rimColor: '#ffd6a5',
      rimIntensity: 1.8,
      volumetricRays: 0.55,
      goboType: null,
      causticsStrength: 0.0,
      skyTop: '#243b6b',
      skyBottom: '#f4a261',
      fogColor: '#e8b48a',
      fogDensity: 0.0085,
      groundKind: 'groundMeadow',
      plinthMode: 'world',
      fov: 54,
      dofStrength: 0.15,
      fisheye: 0.0,
      underwater: 0.0,
      handheldAmount: 0.35,
      droneSweep: true,
      saturation: 1.12,
      contrast: 1.14,
      tintShadow: [0.12, 0.18, 0.32],
      tintHighlight: [1.04, 0.94, 0.82],
      stopMotionFps: 0
    }
  },
  {
    id: 'fluid_sparkle',
    title: '水と流体のきらめき（水×水・しゃぼんだま系）',
    triggerDesc: '「みず」や「しゃぼんだま」が主役となる比較場面',
    vocab: {
      light: ['反射光・コースティクス', '逆光', 'ハードライトとソフトライト'],
      camera: ['一人称視点', 'マクロ撮影', '被写界深度'],
      color: ['同系色', '高彩度', '高コントラスト'],
      texture: ['濡れ感', '屈折', '透光性・サブサーフェススキャタリング'],
      motion: ['慣性', '二次運動', 'フォロースルー'],
      realism: ['ハイパーリアル']
    },
    render: {
      sunColor: '#ffffff',
      sunIntensity: 3.2,
      sunAzimuth: 145,
      sunElevation: 48,
      hemiSky: '#b8f2ff',
      hemiGround: '#4ea8de',
      hemiIntensity: 1.25,
      rimColor: '#90e0ef',
      rimIntensity: 2.1,
      volumetricRays: 0.2,
      goboType: null,
      causticsStrength: 0.72,
      skyTop: '#0077b6',
      skyBottom: '#caf0f8',
      fogColor: '#bfefff',
      fogDensity: 0.004,
      groundKind: 'groundOcean',
      plinthMode: 'wet_stage',
      fov: 42,
      dofStrength: 0.42,
      fisheye: 0.0,
      underwater: 0.0,
      handheldAmount: 0.18,
      droneSweep: false,
      saturation: 1.24,
      contrast: 1.15,
      tintShadow: [0.05, 0.22, 0.34],
      tintHighlight: [0.96, 1.02, 1.05],
      stopMotionFps: 0
    }
  },
  {
    id: 'deep_ocean_whale',
    title: '大海原の巨鯨ステージ（シロナガスクジラ系）',
    triggerDesc: '「シロナガスクジラ」を含む比較場面',
    vocab: {
      light: ['反射光・コースティクス', '体積光', '色温度'],
      camera: ['水中カメラ', '広角', '魚眼'],
      color: ['同系色', '空気遠近法', 'シネマティック'],
      texture: ['濡れ感', '粗さ・ざらつき', '屈折'],
      motion: ['重み', '慣性', 'アイドルモーション'],
      realism: ['シネマティックリアル']
    },
    render: {
      sunColor: '#a8f0ff',
      sunIntensity: 2.8,
      sunAzimuth: 25,
      sunElevation: 68,
      hemiSky: '#48cae4',
      hemiGround: '#023e8a',
      hemiIntensity: 1.3,
      rimColor: '#ade8f4',
      rimIntensity: 1.7,
      volumetricRays: 0.75,
      goboType: null,
      causticsStrength: 0.92,
      skyTop: '#03045e',
      skyBottom: '#0096c7',
      fogColor: '#0077b6',
      fogDensity: 0.013,
      groundKind: 'groundOcean',
      plinthMode: 'world',
      fov: 62,
      dofStrength: 0.18,
      fisheye: 0.16,
      underwater: 1.0,
      handheldAmount: 0.28,
      droneSweep: false,
      saturation: 1.16,
      contrast: 1.1,
      tintShadow: [0.02, 0.16, 0.32],
      tintHighlight: [0.85, 1.02, 1.06],
      stopMotionFps: 0
    }
  },
  {
    id: 'micro_crystal',
    title: 'ミクロと結晶のテーブルトップ（極小アイテム同士）',
    triggerDesc: '「おこめ」「こんぺいとう」「ビーだま」等の極小スケール同士の比較',
    vocab: {
      light: ['側光', '逆光', 'ハードライトとソフトライト'],
      camera: ['マクロ撮影', '被写界深度', '虫の視点'],
      color: ['パステル', '低コントラスト'],
      texture: ['粉っぽさ', '屈折', '透光性・サブサーフェススキャタリング'],
      motion: ['予備動作', 'フォロースルー'],
      realism: ['顕微鏡的']
    },
    render: {
      sunColor: '#fff8ee',
      sunIntensity: 2.7,
      sunAzimuth: 82,
      sunElevation: 24,
      hemiSky: '#ffe5ec',
      hemiGround: '#e8d7c5',
      hemiIntensity: 1.35,
      rimColor: '#ffffff',
      rimIntensity: 2.2,
      volumetricRays: 0.22,
      goboType: null,
      causticsStrength: 0.0,
      skyTop: '#f3d5e5',
      skyBottom: '#fff8f0',
      fogColor: '#fdf4f5',
      fogDensity: 0.006,
      groundKind: 'groundWood',
      plinthMode: 'tabletop',
      fov: 30,
      dofStrength: 0.78,
      fisheye: 0.0,
      underwater: 0.0,
      handheldAmount: 0.12,
      droneSweep: false,
      saturation: 1.06,
      contrast: 0.92,
      tintShadow: [0.28, 0.24, 0.3],
      tintHighlight: [1.03, 1.0, 1.02],
      stopMotionFps: 0
    }
  },
  {
    id: 'juicy_treats',
    title: '朝の光とおやつの食卓（果物・プリン系）',
    triggerDesc: '「いちご」「プリン」「りんご」「すいか」を中心とする比較',
    vocab: {
      light: ['自然光', '逆光', 'ハードライトとソフトライト'],
      camera: ['一人称視点', 'マクロ撮影', '被写界深度'],
      color: ['高彩度', '高コントラスト'],
      texture: ['透光性・サブサーフェススキャタリング', '濡れ感', '粗さ・ざらつき'],
      motion: ['二次運動', '重み', 'フォロースルー'],
      realism: ['ハイパーリアル']
    },
    render: {
      sunColor: '#fff6e0',
      sunIntensity: 3.0,
      sunAzimuth: 130,
      sunElevation: 38,
      hemiSky: '#fff0d6',
      hemiGround: '#c9a27b',
      hemiIntensity: 1.2,
      rimColor: '#ffe8b3',
      rimIntensity: 1.95,
      volumetricRays: 0.18,
      goboType: null,
      causticsStrength: 0.0,
      skyTop: '#8ecae6',
      skyBottom: '#fff3e0',
      fogColor: '#fff5e6',
      fogDensity: 0.003,
      groundKind: 'groundWood',
      plinthMode: 'tabletop',
      fov: 38,
      dofStrength: 0.48,
      fisheye: 0.0,
      underwater: 0.0,
      handheldAmount: 0.15,
      droneSweep: false,
      saturation: 1.28,
      contrast: 1.16,
      tintShadow: [0.22, 0.14, 0.16],
      tintHighlight: [1.05, 1.01, 0.95],
      stopMotionFps: 0
    }
  },
  {
    id: 'dappled_fluffy_stopmotion',
    title: '木漏れ日のふわもこ小動物（こねこ・うさぎ・いぬ・まくら）',
    triggerDesc: '「こねこ」「うさぎ」「いぬ」「まくら」等の毛並み・布もの中心の比較',
    vocab: {
      light: ['木漏れ日', '拡散光', '自然光'],
      camera: ['一人称視点', '被写界深度', '手持ち感'],
      color: ['アースカラー', 'パステル', '低コントラスト'],
      texture: ['繊維感', '透光性・サブサーフェススキャタリング', '濡れ感'],
      motion: ['アイドルモーション', '予備動作', '二次運動'],
      realism: ['ストップモーション風']
    },
    render: {
      sunColor: '#fff3cc',
      sunIntensity: 2.65,
      sunAzimuth: 42,
      sunElevation: 52,
      hemiSky: '#e9f5db',
      hemiGround: '#8c7a5b',
      hemiIntensity: 1.35,
      rimColor: '#fefae0',
      rimIntensity: 1.35,
      volumetricRays: 0.25,
      goboType: 'dappledGobo',
      causticsStrength: 0.0,
      skyTop: '#a3cef1',
      skyBottom: '#fefae0',
      fogColor: '#f4f1de',
      fogDensity: 0.004,
      groundKind: 'groundMeadow',
      plinthMode: 'diorama',
      fov: 42,
      dofStrength: 0.42,
      fisheye: 0.0,
      underwater: 0.0,
      handheldAmount: 0.25,
      droneSweep: false,
      saturation: 1.04,
      contrast: 0.95,
      tintShadow: [0.22, 0.24, 0.18],
      tintHighlight: [1.03, 1.01, 0.94],
      stopMotionFps: 12
    }
  },
  {
    id: 'human_park_doc',
    title: '青空の公園と等身大のくらし（女の子・おとなの人・自転車・雪だるま）',
    triggerDesc: '「女の子」「おとなの人」「じてんしゃ」「ゆきだるま」等の日常等身大比較',
    vocab: {
      light: ['自然光', 'ハードライトとソフトライト', '色温度'],
      camera: ['一人称視点', '手持ち感'],
      color: ['ドキュメンタリー調', '高彩度'],
      texture: ['透光性・サブサーフェススキャタリング', '繊維感', '粉っぽさ', '金属光沢'],
      motion: ['予備動作', '重み', '慣性', 'アイドルモーション'],
      realism: ['フォトリアル']
    },
    render: {
      sunColor: '#fffaf0',
      sunIntensity: 2.9,
      sunAzimuth: 48,
      sunElevation: 54,
      hemiSky: '#90dbf4',
      hemiGround: '#588157',
      hemiIntensity: 1.15,
      rimColor: '#ffffff',
      rimIntensity: 1.1,
      volumetricRays: 0.0,
      goboType: null,
      causticsStrength: 0.0,
      skyTop: '#3a86ff',
      skyBottom: '#d8f3dc',
      fogColor: '#e2f1f8',
      fogDensity: 0.0045,
      groundKind: 'groundMeadow',
      plinthMode: 'world',
      fov: 46,
      dofStrength: 0.12,
      fisheye: 0.0,
      underwater: 0.0,
      handheldAmount: 0.3,
      droneSweep: false,
      saturation: 1.1,
      contrast: 1.05,
      tintShadow: [0.16, 0.2, 0.25],
      tintHighlight: [1.0, 1.0, 1.0],
      stopMotionFps: 0
    }
  },
  {
    id: 'blue_hour_street',
    title: 'ブルーアワーの街角メカ（くるま・バス・じはんき）',
    triggerDesc: '「くるま」「バス」「じはんき」等の都市・乗り物系の比較',
    vocab: {
      light: ['ブルーアワー', '色温度', 'ハードライトとソフトライト'],
      camera: ['広角', '虫の視点', '手持ち感'],
      color: ['補色', '高コントラスト', 'シネマティック'],
      texture: ['金属光沢', '濡れ感', '屈折', '経年変化'],
      motion: ['重み', '慣性', 'フォロースルー'],
      realism: ['フォトリアル']
    },
    render: {
      sunColor: '#ffd180',
      sunIntensity: 2.35,
      sunAzimuth: -65,
      sunElevation: 16,
      hemiSky: '#4361ee',
      hemiGround: '#2b2d42',
      hemiIntensity: 1.25,
      rimColor: '#4cc9f0',
      rimIntensity: 1.85,
      volumetricRays: 0.3,
      goboType: null,
      causticsStrength: 0.0,
      skyTop: '#1d2d50',
      skyBottom: '#4ea8de',
      fogColor: '#2c3e66',
      fogDensity: 0.0065,
      groundKind: 'groundUrban',
      plinthMode: 'wet_stage',
      fov: 58,
      dofStrength: 0.16,
      fisheye: 0.0,
      underwater: 0.0,
      handheldAmount: 0.24,
      droneSweep: false,
      saturation: 1.15,
      contrast: 1.2,
      tintShadow: [0.08, 0.13, 0.28],
      tintHighlight: [1.05, 0.95, 0.84],
      stopMotionFps: 0
    }
  },
  {
    id: 'savanna_natural_history',
    title: '大地と巨獣の博物誌（ゾウ・キリン・きょうりゅう）',
    triggerDesc: '「ゾウ」「キリン」「きょうりゅう」を中心とする大型生物比較',
    vocab: {
      light: ['側光', '黄金時間帯', '自然光'],
      camera: ['望遠圧縮', '肩越し'],
      color: ['アースカラー', '低彩度', '空気遠近法'],
      texture: ['粗さ・ざらつき', '繊維感', '経年変化'],
      motion: ['重み', '慣性', '二次運動', 'アイドルモーション'],
      realism: ['図鑑的・博物画的']
    },
    render: {
      sunColor: '#ffcb85',
      sunIntensity: 3.05,
      sunAzimuth: 86,
      sunElevation: 27,
      hemiSky: '#f4e4c1',
      hemiGround: '#7f5539',
      hemiIntensity: 1.1,
      rimColor: '#ffe5b4',
      rimIntensity: 1.45,
      volumetricRays: 0.28,
      goboType: null,
      causticsStrength: 0.0,
      skyTop: '#6c8ebf',
      skyBottom: '#f3d5b5',
      fogColor: '#e6ccb2',
      fogDensity: 0.006,
      groundKind: 'groundSavanna',
      plinthMode: 'specimen',
      fov: 25,
      dofStrength: 0.2,
      fisheye: 0.0,
      underwater: 0.0,
      handheldAmount: 0.15,
      droneSweep: false,
      saturation: 0.86,
      contrast: 1.08,
      tintShadow: [0.22, 0.18, 0.14],
      tintHighlight: [1.03, 0.98, 0.9],
      stopMotionFps: 0
    }
  },
  {
    id: 'colossal_panorama',
    title: '大空と巨大構造物のパノラマ（おうち・ひこうき・東京ドーム・東京タワー）',
    triggerDesc: '「おうち」「ひこうき」「東京ドーム」「東京タワー」を含む巨大スケール比較',
    vocab: {
      light: ['自然光', '体積光', 'ハードライトとソフトライト'],
      camera: ['ドローン空撮', '虫の視点', '望遠圧縮'],
      color: ['空気遠近法', 'シネマティック', '高コントラスト'],
      texture: ['金属光沢', '粗さ・ざらつき', '繊維感', '透光性・サブサーフェススキャタリング', '経年変化'],
      motion: ['重み', '慣性', '二次運動'],
      realism: ['シネマティックリアル']
    },
    render: {
      sunColor: '#fff4df',
      sunIntensity: 3.15,
      sunAzimuth: 52,
      sunElevation: 40,
      hemiSky: '#8ecae6',
      hemiGround: '#5c677d',
      hemiIntensity: 1.15,
      rimColor: '#e0fbfc',
      rimIntensity: 1.5,
      volumetricRays: 0.45,
      goboType: null,
      causticsStrength: 0.0,
      skyTop: '#1d4ed8',
      skyBottom: '#dbeafe',
      fogColor: '#cbd5e1',
      fogDensity: 0.0095,
      groundKind: 'groundMeadow',
      plinthMode: 'world',
      fov: 48,
      dofStrength: 0.1,
      fisheye: 0.0,
      underwater: 0.0,
      handheldAmount: 0.16,
      droneSweep: true,
      saturation: 1.08,
      contrast: 1.14,
      tintShadow: [0.14, 0.18, 0.28],
      tintHighlight: [1.02, 1.0, 0.98],
      stopMotionFps: 0
    }
  },
  {
    id: 'extreme_scale_awe',
    title: '極端なスケール差の対峙（ちいさな主役 × 巨大な相手）',
    triggerDesc: '倍率40倍以上の極端な大きさ差がある2つを比べた場面',
    vocab: {
      light: ['逆光', '体積光', 'ハードライトとソフトライト'],
      camera: ['肩越し', '虫の視点', '広角', 'ドローン空撮'],
      color: ['空気遠近法', '高コントラスト', 'シネマティック'],
      texture: ['透光性・サブサーフェススキャタリング', '粗さ・ざらつき', '金属光沢'],
      motion: ['重み', '予備動作', 'フォロースルー'],
      realism: ['ハイパーリアル']
    },
    render: {
      sunColor: '#ffe8c2',
      sunIntensity: 3.25,
      sunAzimuth: 148,
      sunElevation: 28,
      hemiSky: '#72efdd',
      hemiGround: '#495057',
      hemiIntensity: 1.15,
      rimColor: '#fff3b0',
      rimIntensity: 2.1,
      volumetricRays: 0.58,
      goboType: null,
      causticsStrength: 0.0,
      skyTop: '#264653',
      skyBottom: '#e9c46a',
      fogColor: '#d8e2dc',
      fogDensity: 0.01,
      groundKind: 'groundMeadow',
      plinthMode: 'world',
      fov: 60,
      dofStrength: 0.22,
      fisheye: 0.05,
      underwater: 0.0,
      handheldAmount: 0.22,
      droneSweep: true,
      saturation: 1.16,
      contrast: 1.18,
      tintShadow: [0.1, 0.18, 0.24],
      tintHighlight: [1.05, 0.99, 0.9],
      stopMotionFps: 0
    }
  },
  {
    id: 'area_diorama',
    title: '観点C「面積」：箱庭ジオラマ俯瞰ステージ',
    triggerDesc: '観点C（面積・床への敷き詰め）を選んだ場面',
    vocab: {
      light: ['拡散光', '側光', '自然光'],
      camera: ['俯瞰', '被写界深度'],
      color: ['アースカラー', '同系色'],
      texture: ['繊維感', '粗さ・ざらつき', '濡れ感'],
      motion: ['予備動作', 'フォロースルー'],
      realism: ['ジオラマ・ミニチュア感']
    },
    render: {
      sunColor: '#fff7e6',
      sunIntensity: 2.85,
      sunAzimuth: 58,
      sunElevation: 58,
      hemiSky: '#e0fbfc',
      hemiGround: '#9c6644',
      hemiIntensity: 1.35,
      rimColor: '#ffffff',
      rimIntensity: 1.2,
      volumetricRays: 0.0,
      goboType: null,
      causticsStrength: 0.0,
      skyTop: '#90caf9',
      skyBottom: '#f5ebe0',
      fogColor: '#ede0d4',
      fogDensity: 0.0035,
      groundKind: 'groundSavanna',
      plinthMode: 'diorama',
      fov: 36,
      dofStrength: 0.68,
      fisheye: 0.0,
      underwater: 0.0,
      handheldAmount: 0.08,
      droneSweep: false,
      saturation: 1.12,
      contrast: 1.06,
      tintShadow: [0.2, 0.18, 0.16],
      tintHighlight: [1.02, 1.0, 0.96],
      stopMotionFps: 0
    }
  },
  {
    id: 'volume_specimen',
    title: '観点D「体積」：透明標本ケース充填ステージ',
    triggerDesc: '観点D（体積・立体容器への詰め込み）を選んだ場面',
    vocab: {
      light: ['拡散光', '逆光', '反射光・コースティクス'],
      camera: ['俯瞰', '広角', '被写界深度'],
      color: ['高コントラスト', 'ドキュメンタリー調'],
      texture: ['屈折', '透光性・サブサーフェススキャタリング'],
      motion: ['重み', '慣性', 'フォロースルー'],
      realism: ['図鑑的・博物画的']
    },
    render: {
      sunColor: '#ffffff',
      sunIntensity: 2.95,
      sunAzimuth: 120,
      sunElevation: 48,
      hemiSky: '#f8f9fa',
      hemiGround: '#adb5bd',
      hemiIntensity: 1.4,
      rimColor: '#caf0f8',
      rimIntensity: 1.9,
      volumetricRays: 0.15,
      goboType: null,
      causticsStrength: 0.25,
      skyTop: '#cfe1f2',
      skyBottom: '#f8f9fa',
      fogColor: '#edf2f4',
      fogDensity: 0.0025,
      groundKind: 'groundMuseum',
      plinthMode: 'specimen',
      fov: 48,
      dofStrength: 0.32,
      fisheye: 0.0,
      underwater: 0.0,
      handheldAmount: 0.1,
      droneSweep: false,
      saturation: 1.08,
      contrast: 1.14,
      tintShadow: [0.18, 0.2, 0.24],
      tintHighlight: [1.0, 1.01, 1.03],
      stopMotionFps: 0
    }
  },
  {
    id: 'same_item_prank',
    title: 'イタズラ積み：同じもの×同じものの無謀タワー',
    triggerDesc: '同じアイテムを2回タップしたイタズラ組み合わせ（人×人、水×水 等）',
    vocab: {
      light: ['自然光', '逆光', 'ハードライトとソフトライト'],
      camera: ['虫の視点', '一人称視点', '魚眼', '手持ち感'],
      color: ['高彩度', '高コントラスト'],
      texture: ['透光性・サブサーフェススキャタリング', '濡れ感', '繊維感'],
      motion: ['予備動作', '重み', '慣性', '二次運動', 'フォロースルー'],
      realism: ['フォトリアル']
    },
    render: {
      sunColor: '#fff6e5',
      sunIntensity: 3.05,
      sunAzimuth: 40,
      sunElevation: 44,
      hemiSky: '#a2d2ff',
      hemiGround: '#6b705c',
      hemiIntensity: 1.2,
      rimColor: '#ffea00',
      rimIntensity: 1.55,
      volumetricRays: 0.2,
      goboType: null,
      causticsStrength: 0.0,
      skyTop: '#4895ef',
      skyBottom: '#fefae0',
      fogColor: '#e9f5f9',
      fogDensity: 0.004,
      groundKind: 'groundMeadow',
      plinthMode: 'world',
      fov: 56,
      dofStrength: 0.2,
      fisheye: 0.14,
      underwater: 0.0,
      handheldAmount: 0.36,
      droneSweep: false,
      saturation: 1.18,
      contrast: 1.12,
      tintShadow: [0.15, 0.18, 0.26],
      tintHighlight: [1.03, 1.01, 0.96],
      stopMotionFps: 0
    }
  }
];

const ARCHETYPE_MAP = Object.fromEntries(SCENE_STYLE_ARCHETYPES.map((a) => [a.id, a]));

export function selectSceneStyle(firstItem, secondItem, perspective, isOpening = false) {
  if (isOpening) {
    return cloneStyle(ARCHETYPE_MAP.opening_monument, firstItem, secondItem, perspective);
  }

  const ids = new Set([firstItem.id, secondItem.id]);
  const val1 = getMetricValue(firstItem, perspective);
  const val2 = getMetricValue(secondItem, perspective);
  const ratio = Math.max(val1, val2) / Math.max(1e-9, Math.min(val1, val2));
  const smallFirst = val1 < val2;

  // Area & Volume perspectives bring distinct spatial realism while blending material cues
  if (perspective === 'area') {
    const base = cloneStyle(ARCHETYPE_MAP.area_diorama, firstItem, secondItem, perspective);
    if (ids.has('whale') || ids.has('water')) {
      base.render.causticsStrength = 0.65;
      base.render.groundKind = 'groundOcean';
    }
    return base;
  }

  if (perspective === 'volume') {
    const base = cloneStyle(ARCHETYPE_MAP.volume_specimen, firstItem, secondItem, perspective);
    if (ids.has('whale')) {
      base.render.underwater = 0.65;
      base.render.causticsStrength = 0.8;
    }
    return base;
  }

  // Whale triggers underwater ocean camera!
  if (ids.has('whale')) {
    return cloneStyle(ARCHETYPE_MAP.deep_ocean_whale, firstItem, secondItem, perspective, smallFirst);
  }

  // Water or Bubble focus
  if ((firstItem.id === 'water' && secondItem.id === 'water') || ids.has('water') || (firstItem.id === 'bubble' && secondItem.id === 'bubble')) {
    if (ratio < 40) {
      return cloneStyle(ARCHETYPE_MAP.fluid_sparkle, firstItem, secondItem, perspective, smallFirst);
    }
  }

  // Same item x Same item prank stack
  if (firstItem.id === secondItem.id) {
    const base = cloneStyle(ARCHETYPE_MAP.same_item_prank, firstItem, secondItem, perspective, false);
    if (['cat', 'bunny', 'dog', 'pillow'].includes(firstItem.id)) {
      base.render.stopMotionFps = 12;
      base.render.goboType = 'dappledGobo';
      base.vocab.realism = ['ストップモーション風'];
      base.vocab.light = ['木漏れ日', '拡散光'];
    }
    return base;
  }

  // Extreme scale ratio (>= 40x)
  if (ratio >= 40) {
    return cloneStyle(ARCHETYPE_MAP.extreme_scale_awe, firstItem, secondItem, perspective, smallFirst);
  }

  // Colossal landmarks & aircraft
  if (ids.has('tower') || ids.has('dome') || ids.has('airplane') || ids.has('house')) {
    return cloneStyle(ARCHETYPE_MAP.colossal_panorama, firstItem, secondItem, perspective, smallFirst);
  }

  // Large beasts & dinosaurs -> Savanna Natural History + Telephoto Compression
  if (ids.has('elephant') || ids.has('giraffe') || ids.has('trex')) {
    return cloneStyle(ARCHETYPE_MAP.savanna_natural_history, firstItem, secondItem, perspective, smallFirst);
  }

  // Urban vehicles & vending machine -> Blue Hour Street
  if (ids.has('car') || ids.has('bus') || ids.has('vending')) {
    return cloneStyle(ARCHETYPE_MAP.blue_hour_street, firstItem, secondItem, perspective, smallFirst);
  }

  // Micro items -> Macro tabletop
  const microIds = ['rice', 'konpeito', 'marble'];
  if (microIds.includes(firstItem.id) && microIds.includes(secondItem.id)) {
    return cloneStyle(ARCHETYPE_MAP.micro_crystal, firstItem, secondItem, perspective, smallFirst);
  }

  // Fluffy creatures & pillows -> Dappled sunlight + tactile stop-motion feel
  const fluffyIds = ['cat', 'bunny', 'dog', 'pillow'];
  if (fluffyIds.includes(firstItem.id) && fluffyIds.includes(secondItem.id)) {
    return cloneStyle(ARCHETYPE_MAP.dappled_fluffy_stopmotion, firstItem, secondItem, perspective, smallFirst);
  }

  // Juicy foods & treats
  const foodIds = ['rice', 'konpeito', 'marble', 'strawberry', 'pudding', 'bubble', 'apple', 'watermelon'];
  if (foodIds.includes(firstItem.id) && foodIds.includes(secondItem.id)) {
    return cloneStyle(ARCHETYPE_MAP.juicy_treats, firstItem, secondItem, perspective, smallFirst);
  }

  // Default everyday human/park scale
  return cloneStyle(ARCHETYPE_MAP.human_park_doc, firstItem, secondItem, perspective, smallFirst);
}

function cloneStyle(archetype, firstItem, secondItem, perspective, smallFirst = false) {
  const cloned = {
    id: archetype.id,
    title: archetype.title,
    vocab: {
      light: [...archetype.vocab.light],
      camera: [...archetype.vocab.camera],
      color: [...archetype.vocab.color],
      texture: Array.from(new Set([...archetype.vocab.texture, ...firstItem.textureTags, ...secondItem.textureTags])),
      motion: [...archetype.vocab.motion],
      realism: [...archetype.vocab.realism]
    },
    render: { ...archetype.render, smallFirst }
  };

  if (smallFirst && !cloned.vocab.camera.includes('肩越し')) {
    cloned.vocab.camera.unshift('肩越し');
  }
  if (perspective === 'width' && !cloned.vocab.camera.includes('望遠圧縮') && cloned.render.fov > 40) {
    cloned.render.fov = Math.max(34, cloned.render.fov - 10);
  }
  return cloned;
}
