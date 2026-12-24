export const ADOPT = 20,
  HATCH = 30,
  EXP_LV = 100
export const STAGES = ['宠物蛋', '幼体', '成长', '传说']
export const RULES = [
  { id: 'answer', label: '积极发言', desc: '主动回答', pts: 5 },
  { id: 'correct', label: '回答正确', desc: '答对问题', pts: 10 },
  { id: 'help', label: '帮助同学', desc: '热心协助', pts: 8 },
  { id: 'homework', label: '作业优秀', desc: '按时完成', pts: 15 },
  { id: 'discipline', label: '遵守纪律', desc: '课堂规范', pts: 5 },
  { id: 'creative', label: '创意发言', desc: '独特见解', pts: 12 },
  { id: 'late', label: '迟到早退', desc: '影响秩序', pts: -5, neg: 1 },
  { id: 'noise', label: '扰乱课堂', desc: '喧哗打闹', pts: -8, neg: 1 },
]
export const SPECIES = {
  flame: {
    eggName: '烈焰蛋',
    petName: '焰魔崽',
    desc: '尖角焰尾的小火灵，脾气火爆',
    colors: ['#ff7a2f', '#c92a2a'],
    color3d: {
      main: 0xff7a2f,
      dark: 0x8b1a1a,
      accent: 0xffd43b,
      light: 0xffa94d,
      belly: 0xc92a2a,
      horn: 0x111827,
      outline: 0x4a1020,
    },
    stages: ['烈焰蛋', '焰魔幼体', '焰魔灵体', '焰魔之王'],
    emoji: '\uD83E\uDD8A',
  },
  aqua: {
    eggName: '碧波蛋',
    petName: '泡泡龟',
    desc: '背着水滴小屋的游泳健将',
    colors: ['#7dd3fc', '#0284c7'],
    color3d: { main: 0x5ec8ff, dark: 0x0284c7, accent: 0xbfe7ff, light: 0xe0f7ff, belly: 0xffffff },
    stages: ['碧波蛋', '泡泡幼龟', '碧波灵龟', '深海神龟'],
    emoji: '\uD83D\uDC22',
  },
  leaf: {
    eggName: '翠叶蛋',
    petName: '芽芽兔',
    desc: '喜欢在树荫下蹦跳的森林伙伴',
    colors: ['#86efac', '#16a34a'],
    color3d: { main: 0x6ee7a8, dark: 0x16a34a, accent: 0xfde68a, light: 0xdcfce7, belly: 0xf0fdf4 },
    stages: ['翠叶蛋', '芽芽幼兔', '森林灵兔', '翠叶神兔'],
    emoji: '\uD83D\uDC30',
  },
  star: {
    eggName: '星芒蛋',
    petName: '星翼龙',
    desc: '在夜空收集星光的小飞龙',
    colors: ['#c4b5fd', '#7c3aed'],
    color3d: { main: 0xa78bfa, dark: 0x6d28d9, accent: 0xfde047, light: 0xede9fe, belly: 0xf5f3ff },
    stages: ['星芒蛋', '星翼幼龙', '星辉灵龙', '星空神龙'],
    emoji: '\uD83E\uDD89',
  },
  volt: {
    eggName: '闪电蛋',
    petName: '霹雳鼠',
    desc: '电光闪闪的活力小精灵',
    colors: ['#fde047', '#eab308'],
    color3d: { main: 0xfacc15, dark: 0xca8a04, accent: 0xffffff, light: 0xfef9c3, belly: 0xfffbeb },
    stages: ['闪电蛋', '霹雳幼鼠', '闪电灵鼠', '雷霆神鼠'],
    emoji: '\u26A1',
  },
}
export const SHOP = [
  { id: 'snack', name: '能量零食', icon: '\uD83C\uDF6A', price: 10, exp: 25, desc: '+25 经验' },
  { id: 'meal', name: '营养大餐', icon: '\uD83C\uDF72', price: 25, exp: 60, desc: '+60 经验' },
  { id: 'toy', name: '趣味玩具', icon: '\uD83E\uDDF8', price: 15, exp: 35, desc: '+35 经验' },
  { id: 'vitamin', name: '成长维生素', icon: '\uD83D\uDC8A', price: 40, exp: 100, desc: '+100 经验' },
  { id: 'evolve', name: '进化水晶', icon: '\u2728', price: 50, evolve: 1, desc: '直升下一阶段' },
  { id: 'legend', name: '传说祝福', icon: '\uD83C\uDF1F', price: 80, exp: 150, desc: '+150 经验' },
]
export const MOODS = {
  idle: '休息中…',
  happy: '开心活跃！',
  eat: '进食中…',
  evolve: '进化光芒！',
  hatch: '孵化中…',
}
