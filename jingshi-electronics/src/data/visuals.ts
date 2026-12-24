import type { VisualVariant } from "@/components/SiteVisual";

export type { VisualVariant };

export const siteImages = {
  hero: "hero" as VisualVariant,
  productsBanner: "banner-products" as VisualVariant,
  aboutBanner: "banner-about" as VisualVariant,
  warehouse: "warehouse" as VisualVariant,
  pcb: "pcb" as VisualVariant,
  chip: "ic" as VisualVariant,
  circuit: "circuit" as VisualVariant,
};

export const productLineImages: VisualVariant[] = [
  "passive",
  "discrete",
  "mos",
  "ic",
];

const categoryVariants: Record<string, VisualVariant> = {
  电源管理IC: "ic",
  LED驱动: "circuit",
  "保护/开关IC": "mos",
  逻辑芯片: "ic",
  被动元件: "passive",
  "MOS/场效应管": "mos",
};

export function getCategoryVisual(category: string): VisualVariant {
  if (categoryVariants[category]) return categoryVariants[category];
  if (/MOS|场效应/i.test(category)) return "mos";
  if (/电阻|电容|电感|被动/i.test(category)) return "passive";
  if (/IC|芯片|驱动|逻辑/i.test(category)) return "ic";
  return "ic";
}

export const productLines = [
  { title: "电阻 / 电容 / 电感", desc: "被动元件研发生产与销售" },
  { title: "二三极管 / 开关连接器", desc: "分立器件与连接方案配套" },
  { title: "场效应管（MOS）", desc: "MOS系列产品代理销售" },
  { title: "IC集成电路", desc: "电源、驱动、保护、逻辑等IC配套" },
] as const;

export const serviceItems = [
  {
    title: "现货闪送",
    desc: "常用型号常备库存，紧急缺料快速调拨，缩短等待时间。",
    variant: "warehouse" as VisualVariant,
  },
  {
    title: "缩短交期",
    desc: "优先排产与加急采购通道，配合项目节点，保障交付节奏。",
    variant: "pcb" as VisualVariant,
  },
  {
    title: "库存优化",
    desc: "安全库存建议、呆滞料处理与补货策略，降低持有成本。",
    variant: "circuit" as VisualVariant,
  },
  {
    title: "BOM 配套",
    desc: "一站式 BOM 元器件配套与替代选型，减少多方采购协调。",
    variant: "bom" as VisualVariant,
  },
] as const;
