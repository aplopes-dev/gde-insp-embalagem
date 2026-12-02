import { getServerSession } from "next-auth";
import { authOptions } from "@/libs/auth";
import {
  BlisterCapacityConflictError,
  BlisterCapacityNotFoundError,
  loadBlisterCapacityDetail,
  updateBlisterCapacity,
} from "@/usecases/blister-capacity/blister-capacity-service";

function forbidden() {
  return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 });
}

async function requireSupervisor() {
  const session = await getServerSession(authOptions);
  const user = session?.user as { id?: string; role?: string } | undefined;
  if (!user || user.role !== "SUPERVISOR") return { error: forbidden() };
  if (!user.id) {
    return {
      error: Response.json({ error: "Sessão sem utilizador." }, { status: 401 }),
    };
  }
  return { userId: user.id };
}

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  const auth = await requireSupervisor();
  if ("error" in auth) return auth.error;

  const id = Number(params.id);
  if (!Number.isInteger(id)) {
    return Response.json({ error: "Id de blister inválido." }, { status: 400 });
  }

  const opRef = new URL(req.url).searchParams.get("opRef") ?? undefined;

  try {
    const detail = await loadBlisterCapacityDetail(id, opRef);
    return Response.json(detail);
  } catch (error) {
    if (error instanceof BlisterCapacityNotFoundError) {
      return Response.json({ error: error.message }, { status: 404 });
    }
    const message = error instanceof Error ? error.message : "Erro ao carregar blister";
    return Response.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const auth = await requireSupervisor();
  if ("error" in auth) return auth.error;

  const id = Number(params.id);
  if (!Number.isInteger(id)) {
    return Response.json({ error: "Id de blister inválido." }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return Response.json({ error: "Pedido inválido." }, { status: 400 });
  }

  const opRef = typeof body.opRef === "string" ? body.opRef.slice(0, 40) : undefined;

  try {
    const result = await updateBlisterCapacity({
      blisterTypeId: id,
      userId: auth.userId,
      opRef,
      update: {
        expectedSlots: body.expectedSlots,
        expectedLimitPerBox: body.expectedLimitPerBox,
        slots: body.slots,
        limitPerBox: body.limitPerBox,
        acknowledged: body.acknowledged,
      },
    });

    if (!result.ok) {
      return Response.json({ error: result.error }, { status: result.status });
    }

    const detail = await loadBlisterCapacityDetail(id, opRef);
    return Response.json(detail);
  } catch (error) {
    if (error instanceof BlisterCapacityNotFoundError) {
      return Response.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof BlisterCapacityConflictError) {
      return Response.json({ error: error.message }, { status: 409 });
    }
    const message = error instanceof Error ? error.message : "Erro ao gravar capacidade";
    return Response.json({ error: message }, { status: 500 });
  }
}
