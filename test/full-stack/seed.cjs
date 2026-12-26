const { createRequire } = require("node:module");

function assertTestDatabase(environment) {
  let url;
  let shadow;
  try {
    url = new URL(environment.DATABASE_URL);
    shadow = new URL(environment.SHADOW_DATABASE_URL);
  } catch {
    throw new Error("E2E fixtures require the dedicated Compose database.");
  }
  if (
    environment.NODE_ENV !== "test" ||
    environment.MHW_E2E !== "1" ||
    !/^[a-f0-9]{64}$/.test(environment.E2E_PASSWORD || "") ||
    url.protocol !== "mysql:" ||
    url.hostname !== "mysql" ||
    url.port !== "3306" ||
    url.pathname !== "/mhw_e2e" ||
    url.username !== "mhw_e2e" ||
    !url.password ||
    url.search ||
    url.hash ||
    shadow.protocol !== "mysql:" ||
    shadow.host !== url.host ||
    shadow.username !== url.username ||
    shadow.password !== url.password ||
    shadow.pathname !== "/mhw_e2e_shadow" ||
    shadow.search ||
    shadow.hash
  ) {
    throw new Error("E2E fixtures refuse this environment.");
  }
}

async function seedCategoryBreakdown(prisma, userId, operationDate) {
  for (const [title, code, amount] of [
    ["Plein E2E", "TRANSPORT_FUEL", "120.00"],
    ["Abonnement E2E", "TRANSPORT_PUBLIC", "50.00"],
    ["Frais E2E", "TRANSPORT", "30.00"],
  ]) {
    const category = await prisma.operationCategory.findFirstOrThrow({
      where: { userId, template: { code } },
      select: { id: true },
    });
    const existing = await prisma.oneOffOperationRecord.findFirst({
      where: { userId, title },
    });
    const data = {
      userId,
      title,
      amount,
      currency: "EUR",
      operationDate,
      categoryId: category.id,
    };
    if (existing)
      await prisma.oneOffOperationRecord.update({
        where: { id: existing.id },
        data,
      });
    else await prisma.oneOffOperationRecord.create({ data });
  }
}

async function seed() {
  assertTestDatabase(process.env);
  // Resolve the immutable backend image's generated Prisma client and argon2.
  const backendRequire = createRequire("/app/package.json");
  const { PrismaClient } = backendRequire("@prisma/client");
  const argon2 = backendRequire("argon2");
  const { UserRepo } = backendRequire("./dist/modules/user/userRepo.js");
  const prisma = new PrismaClient();
  const users = new UserRepo(prisma, {});
  try {
    const password = await argon2.hash(process.env.E2E_PASSWORD);
    const month = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Paris",
      year: "numeric",
      month: "2-digit",
    }).format(new Date());
    const monthStart = new Date(`${month}-01T00:00:00Z`);
    for (const project of ["mobile", "tablet", "desktop"]) {
      for (const journey of [
        "operations",
        "category-breakdown",
        "fixed-charges",
        "events",
        "simulation",
        "trajectories",
        "recovery",
        "session",
        "multitab",
        "privacy-a",
        "privacy-b",
      ]) {
        const email = `${project}-${journey}@example.com`;
        const user =
          (await prisma.utilisateur.findUnique({ where: { email } })) ??
          (await users.create({
            email,
            firstname: "Happy",
            lastname: "E2E",
            password,
          }));
        await prisma.utilisateur.update({
          where: { id: user.id },
          data: { password, verified: true },
        });
        await prisma.operationCategory.createMany({
          data: [{ userId: user.id, name: "Courant", color: "#275DAD" }],
          skipDuplicates: true,
        });
        if (journey === "category-breakdown")
          await seedCategoryBreakdown(prisma, user.id, monthStart);
        for (const [typeOperation, titre, montant] of [
          ["REVENU", "E2E revenu fixe", "2000.00"],
          ["CHARGE", "E2E charge fixe", "800.00"],
        ]) {
          const existing = await prisma.operationFixe.findFirst({
            where: { userId: user.id, titre },
          });
          const data = {
            titre,
            montant,
            devise: "EUR",
            typeOperation,
            userId: user.id,
          };
          if (existing)
            await prisma.operationFixe.update({
              where: { idOperationFixe: existing.idOperationFixe },
              data,
            });
          else await prisma.operationFixe.create({ data });
        }
      }
    }
    console.log("Dedicated E2E fixtures are ready.");
  } finally {
    await prisma.$disconnect();
  }
}

module.exports = { assertTestDatabase };
if (require.main === module) {
  const action = process.argv.includes("--check")
    ? Promise.resolve().then(() => assertTestDatabase(process.env))
    : seed();
  action.catch(() => {
    // Never dump SQL arguments, credentials or Prisma connection details.
    console.error("E2E fixture initialization failed.");
    process.exitCode = 1;
  });
}
