import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest, NextResponse } from "next/server";
import { cache } from "react";
import { COOKIE_NAME, MAX_AGE_SECONDS } from "@/lib/constants";
import { prisma } from "@/lib/prisma";

function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function cookieOptions(req: NextRequest) {
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0].trim();
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: req.nextUrl.protocol === "https:" || proto === "https",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  };
}

export async function applySessionCookie(
  res: NextResponse,
  userId: string,
  req: NextRequest,
) {
  const token = randomBytes(32).toString("base64url");
  const previous = req.cookies.get(COOKIE_NAME)?.value;
  const now = new Date();
  await prisma.$transaction([
    prisma.session.deleteMany({
      where: {
        OR: [
          { expiresAt: { lte: now } },
          ...(previous ? [{ tokenHash: digest(previous) }] : []),
        ],
      },
    }),
    prisma.session.create({
      data: {
        userId,
        tokenHash: digest(token),
        expiresAt: new Date(now.getTime() + MAX_AGE_SECONDS * 1000),
      },
    }),
  ]);
  res.cookies.set(COOKIE_NAME, token, cookieOptions(req));
  return res;
}

export async function expireSessionCookie(res: NextResponse, req: NextRequest) {
  const current = req.cookies.get(COOKIE_NAME)?.value;
  if (current)
    await prisma.session.deleteMany({ where: { tokenHash: digest(current) } });
  res.cookies.set(COOKIE_NAME, "", { ...cookieOptions(req), maxAge: 0 });
  return res;
}

// Cached only within a server render. Each API request checks the live account.
export const getSession = cache(async () => {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token || token.length !== 43) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash: digest(token) },
    select: {
      expiresAt: true,
      user: {
        select: {
          id: true,
          username: true,
          name: true,
          role: true,
          active: true,
          phone: true,
        },
      },
    },
  });
  if (!session?.user.active || session.expiresAt.getTime() <= Date.now())
    return null;
  return session.user;
});
