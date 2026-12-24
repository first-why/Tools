export const company = {
  name: "东莞市晶世电子有限公司",
  nameEn: "Dongguan JingShi Electronics Co., Ltd",
  shortName: "晶世电子",
  founded: "2024",
  location: "东莞市塘厦镇",
  tagline: "电子元器件一站式配套服务",
  description:
    "晶世电子成立于 2024 年，位于广东东莞塘厦镇。我们面向电子制造团队提供电阻、电容、电感、分立器件、连接器及集成电路的选型与配套服务。",
  mission:
    "从核对原厂型号、确认封装到跟进入库和发货，让采购与工程团队更容易掌握每一项物料的进展。",
  applications: [
    "汽车工业",
    "物联网",
    "智慧照明",
    "医疗系统",
    "电源",
    "5G通信",
    "家用电器",
    "检测设备",
  ],
  culture: {
    vision: "区域领先的电子科技公司",
    values: ["诚信", "敬业", "务实", "创新"],
    strategy: ["国际化", "品牌化", "专业化"],
    goals: ["成就客户", "成就品牌", "成就员工"],
    spirit: ["诚信", "合作", "共赢", "使命"],
  },
  philosophy: [
    { title: "远见", desc: "洞察行业趋势，布局长远发展" },
    { title: "决策", desc: "科学决策，把握市场机遇" },
    { title: "团结", desc: "协作共进，凝聚团队力量" },
    { title: "创新", desc: "持续创新，引领技术升级" },
    { title: "诚信", desc: "诚信铸就品质，创新引领未来" },
  ],
  advantages: [
    {
      code: "01",
      title: "强大的执行力",
      desc: "从生产到发货的每一个环节严格遵从标准，确保交付及时可靠。",
    },
    {
      code: "02",
      title: "精准的营销能力",
      desc: "深入理解客户需求，提供匹配的元器件选型与配套方案。",
    },
    {
      code: "03",
      title: "对项目的深刻理解",
      desc: "覆盖汽车、物联网、照明、医疗、5G等多领域应用场景。",
    },
    {
      code: "04",
      title: "丰富的产品运营经验",
      desc: "完善的质量管理体系，保障产品精密性与耐用性。",
    },
  ],
  coreTech: [
    {
      title: "型号核对",
      desc: "按原厂料号、封装和关键参数核对清单，标记需要补充的信息。",
    },
    {
      title: "元件配套",
      desc: "把电阻、电容、连接器和芯片按项目归集，分项确认数量与交期。",
    },
    {
      title: "交付跟进",
      desc: "将采购、仓库和销售记录关联到具体型号，跟进订单和库存变化。",
    },
  ],
  team: {
    title: "我们的团队",
    desc: "销售、采购与仓库围绕同一份物料清单协作，从询价到交付都有记录可查。",
  },
  contact: {
    phone: process.env.NEXT_PUBLIC_COMPANY_PHONE?.trim() || "",
    email: process.env.NEXT_PUBLIC_COMPANY_EMAIL?.trim() || "",
    address:
      process.env.NEXT_PUBLIC_COMPANY_ADDRESS?.trim() || "广东省东莞市塘厦镇",
    workTime: "周一至周六 9:00–18:00",
  },
} as const;

export const navItems = [
  { href: "/", label: "首页" },
  { href: "/about", label: "关于公司" },
  { href: "/products", label: "公司产品" },
  { href: "/partners", label: "合作伙伴" },
  { href: "/contact", label: "联系我们" },
] as const;
