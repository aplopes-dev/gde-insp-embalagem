import { getServerSession } from "next-auth";
import { authOptions } from "@/libs/auth";
import db from "@/providers/database";
import { blisterSearchWhere } from "@/usecases/blister-capacity/capacity-values";

function forbidden() {
  return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 });
}

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (role !== "SUPERVISOR") return forbidden();

  const query = new URL(req.url).searchParams.get("q") ?? "";
  const where = blisterSearchWhere(query);
  if (!where) {
    return Response.json([]);
  }

  try {
    const blisterTypes = await db.blisterType.findMany({
      where,
      orderBy: { name: "asc" },
      take: 20,
      select: {
        id: true,
        name: true,
        code: true,
        slots: true,
        limitPerBox: true,
      },
    });
    return Response.json(blisterTypes);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro ao procurar blister";
    return Response.json({ error: message }, { status: 500 });
  }
}
