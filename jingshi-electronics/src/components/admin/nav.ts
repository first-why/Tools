export type NavItem = {
  href: string;
  label: string;
  exact?: boolean;
};

export type NavGroup = {
  title: string;
  items: NavItem[];
};

export const navGroupsAdmin: NavGroup[] = [
  {
    title: "工作台",
    items: [
      { href: "/admin", label: "总览", exact: true },
      { href: "/admin/approvals", label: "审批中心" },
    ],
  },
  {
    title: "业务",
    items: [
      { href: "/admin/products", label: "产品管理" },
      { href: "/admin/inventory", label: "库存管理" },
      { href: "/admin/purchases", label: "采购进货" },
      { href: "/admin/production", label: "生产管理" },
      { href: "/admin/orders", label: "客户订单" },
      { href: "/admin/psi", label: "进销存" },
      { href: "/admin/reconciliation", label: "对账中心" },
    ],
  },
  {
    title: "客户",
    items: [
      { href: "/admin/customers", label: "客户档案" },
      { href: "/admin/inquiries", label: "询价留言" },
      { href: "/admin/bom", label: "BOM 配单" },
      { href: "/admin/visitors", label: "注册访客" },
    ],
  },
  {
    title: "设置",
    items: [
      { href: "/admin/partners", label: "合作品牌" },
      { href: "/admin/users", label: "员工账号" },
      { href: "/admin/logs", label: "日志与导出" },
    ],
  },
];

export const navGroupsStaff: NavGroup[] = [
  {
    title: "工作台",
    items: [
      { href: "/admin", label: "总览", exact: true },
      { href: "/admin/approvals", label: "我的申请" },
    ],
  },
  {
    title: "业务",
    items: [
      { href: "/admin/products", label: "产品管理" },
      { href: "/admin/inventory", label: "库存管理" },
      { href: "/admin/purchases", label: "采购进货" },
      { href: "/admin/production", label: "生产管理" },
      { href: "/admin/orders", label: "客户订单" },
      { href: "/admin/psi", label: "进销存" },
      { href: "/admin/reconciliation", label: "对账中心" },
    ],
  },
  {
    title: "客户",
    items: [
      { href: "/admin/customers", label: "客户档案" },
      { href: "/admin/inquiries", label: "询价留言" },
      { href: "/admin/bom", label: "BOM 配单" },
      { href: "/admin/visitors", label: "注册访客" },
      { href: "/admin/partners", label: "合作品牌" },
    ],
  },
];

export function flattenNav(groups: NavGroup[]) {
  return groups.flatMap((g) => g.items);
}
