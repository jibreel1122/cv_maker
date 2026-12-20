import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canAccessCv } from "@/lib/permissions";
import { getCurrentUser } from "@/lib/session";
import { sameOrigin } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/cv/[id]/duplicate — copy one of the current user's CVs so it can
// be tailored to another job without changing the original.
export async function POST(request, { params }) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { id } = await params;
  const source = await prisma.cV.findUnique({ where: { id } });
  const verdict = canAccessCv({ cv: source, user, adminAllowed: false });
  if (!verdict.allowed) {
    return NextResponse.json(
      { error: verdict.reason === "not-found" ? "CV not found." : "Forbidden." },
      { status: verdict.reason === "not-found" ? 404 : 403 }
    );
  }

  const copy = await prisma.cV.create({
    data: {
      userId: user.id,
      title: `${source.title} (Copy)`.slice(0, 120),
      templateId: source.templateId,
      data: source.data,
      fullName: source.fullName,
      jobTitle: source.jobTitle,
    },
    select: { id: true },
  });

  return NextResponse.json(copy, { status: 201 });
}
