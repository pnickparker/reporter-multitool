import { NextRequest, NextResponse } from "next/server";
import { TEAM_MEMBER_COOKIE, matchExistingName, normalizeName, signMember, teamSecret } from "@/lib/auth/team";
import { knownTeamNames } from "@/lib/auth/team-member";

/** "Who are you?": remembers the chosen name on this phone, then goes on to where the person was headed. */
export async function POST(req: NextRequest) {
  const formData = await req.formData();
  const next = formData.get("next");
  const redirectPath = typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/";

  const typed = normalizeName(formData.get("name"));
  if (!typed) {
    const url = new URL("/who", req.url);
    url.searchParams.set("error", "1");
    url.searchParams.set("next", redirectPath);
    return NextResponse.redirect(url, { status: 303 });
  }
  const name = matchExistingName(typed, await knownTeamNames());

  const res = NextResponse.redirect(new URL(redirectPath, req.url), { status: 303 });
  res.cookies.set(TEAM_MEMBER_COOKIE, signMember(name, teamSecret()), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
    path: "/",
  });
  return res;
}
