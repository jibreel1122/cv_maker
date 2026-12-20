import { beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/cv/[id]/duplicate/route";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";
import { sameOrigin } from "@/lib/security";

vi.mock("@/lib/prisma", () => ({
  prisma: { cV: { findUnique: vi.fn(), create: vi.fn() } },
}));
vi.mock("@/lib/session", () => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/security", () => ({ sameOrigin: vi.fn() }));

const cv = { id: "cv-fixture", userId: "owner", title: "Synthetic CV", templateId: "core",
  data: { profile: "synthetic" }, fullName: "Sample Person", jobTitle: "Engineer" };
const request = new Request("http://localhost/api/cv/cv-fixture/duplicate", { method: "POST" });
const context = { params: Promise.resolve({ id: cv.id }) };

beforeEach(() => {
  vi.resetAllMocks();
  sameOrigin.mockReturnValue(true);
  getCurrentUser.mockResolvedValue({ id: "owner", role: "user" });
  prisma.cV.findUnique.mockResolvedValue(cv);
  prisma.cV.create.mockResolvedValue({ id: "new-fixture" });
});

it("creates an independent copy for its owner", async () => {
  const response = await POST(request, context);
  expect(response.status).toBe(201);
  expect(await response.json()).toEqual({ id: "new-fixture" });
  expect(prisma.cV.findUnique).toHaveBeenCalledWith({ where: { id: cv.id } });
  expect(prisma.cV.create).toHaveBeenCalledWith({
    data: { userId: "owner", title: "Synthetic CV (Copy)", templateId: "core",
      data: cv.data, fullName: cv.fullName, jobTitle: cv.jobTitle },
    select: { id: true },
  });
});

it("rejects an anonymous request without writing", async () => {
  getCurrentUser.mockResolvedValue(null);
  expect((await POST(request, context)).status).toBe(401);
  expect(prisma.cV.create).not.toHaveBeenCalled();
});

it("does not copy a CV owned by another account", async () => {
  getCurrentUser.mockResolvedValue({ id: "another-account", role: "user" });
  expect((await POST(request, context)).status).toBe(403);
  expect(prisma.cV.create).not.toHaveBeenCalled();
});
