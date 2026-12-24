export const INTERNAL_ROLES = ["admin", "staff"] as const;

export type InternalRole = (typeof INTERNAL_ROLES)[number];
export type AccountRole = InternalRole | "visitor";

export function isInternalRole(
  role: string | null | undefined,
): role is InternalRole {
  return role === "admin" || role === "staff";
}

export function roleLabel(role: string) {
  if (role === "admin") return "管理员";
  if (role === "staff") return "员工";
  return "访客";
}
