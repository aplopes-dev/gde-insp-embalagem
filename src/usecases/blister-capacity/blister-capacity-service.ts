import db from "@/providers/database";
import { getOpFromRef } from "@/shared/services/jerp";
import { OpStatus } from "@prisma/client";
import {
  capacityDiffers,
  piecesPerBox,
  piecesPerBoxOrNull,
  validateCapacityUpdate,
  type CapacityUpdateInput,
} from "./capacity-values";
import { pickJerpBlisterCapacity } from "./pick-jerp-blister-capacity";
import { summarizeBlisterImpact } from "./summarize-blister-impact";

export class BlisterCapacityNotFoundError extends Error {
  constructor() {
    super("Blister não encontrado.");
    this.name = "BlisterCapacityNotFoundError";
  }
}

export class BlisterCapacityConflictError extends Error {
  constructor() {
    super(
      "A capacidade deste blister mudou desde a consulta. Atualize a tela e confirme de novo."
    );
    this.name = "BlisterCapacityConflictError";
  }
}

export type JerpCapacityRead =
  | {
      ok: true;
      slots: number | null;
      limitPerBox: number | null;
      piecesPerBox: number | null;
      opRef: string;
      opCode: string;
      refSource: "informed" | "latest_op";
      packagingName: string;
      differsFromGde: boolean;
    }
  | {
      ok: false;
      error: string;
      opRef: string | null;
      refSource: "informed" | "latest_op" | "none";
    };

const HISTORY_LIMIT = 30;

export async function loadBlisterCapacityDetail(blisterTypeId: number, opRef?: string) {
  const blister = await db.blisterType.findUnique({ where: { id: blisterTypeId } });
  if (!blister) throw new BlisterCapacityNotFoundError();

  const [ops, history] = await Promise.all([
    db.op.findMany({
      where: { blisterTypeId },
      select: {
        code: true,
        status: true,
        product: { select: { id: true, code: true, name: true } },
        OpBox: {
          select: {
            packedAt: true,
            OpBoxBlister: { select: { quantity: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.blisterCapacityChange.findMany({
      where: { blisterTypeId },
      orderBy: { createdAt: "desc" },
      take: HISTORY_LIMIT,
      include: { user: { select: { name: true, email: true } } },
    }),
  ]);

  const impact = summarizeBlisterImpact(
    ops.map((op) => ({
      code: op.code,
      status: op.status,
      product: op.product,
      boxes: op.OpBox.map((box) => ({
        packedAt: box.packedAt,
        quantities: box.OpBoxBlister.map((blisterRow) => blisterRow.quantity),
      })),
    }))
  );

  const jerp = await readJerpCapacity(blisterTypeId, blister.slots, blister.limitPerBox, opRef);

  return {
    blister: {
      id: blister.id,
      name: blister.name,
      code: blister.code,
      description: blister.description,
      slots: blister.slots,
      limitPerBox: blister.limitPerBox,
      piecesPerBox: piecesPerBox(blister.slots, blister.limitPerBox),
    },
    products: impact.products,
    pendingOps: impact.pendingOps,
    pendingOpCount: impact.pendingOpCount,
    completedOpCount: impact.completedOpCount,
    jerp,
    history: history.map((row) => ({
      id: row.id,
      createdAt: row.createdAt.toISOString(),
      userName: row.user.name,
      userEmail: row.user.email,
      previousSlots: row.previousSlots,
      previousLimitPerBox: row.previousLimitPerBox,
      newSlots: row.newSlots,
      newLimitPerBox: row.newLimitPerBox,
      jerpSlots: row.jerpSlots,
      jerpLimitPerBox: row.jerpLimitPerBox,
      jerpOpRef: row.jerpOpRef,
      jerpReadError: row.jerpReadError,
      pendingOpCount: row.pendingOpCount,
    })),
  };
}

export async function readJerpCapacity(
  blisterTypeId: number,
  gdeSlots: number,
  gdeLimitPerBox: number,
  opRef?: string
): Promise<JerpCapacityRead> {
  const informed = opRef?.trim() ?? "";
  let ref = informed;
  let refSource: "informed" | "latest_op" = "informed";

  if (!ref) {
    const latest = await db.op.findFirst({
      where: { blisterTypeId },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });
    if (!latest) {
      return {
        ok: false,
        error:
          "Nenhuma OP local deste blister. Informe o número ou o id de uma OP no JERP para comparar.",
        opRef: null,
        refSource: "none",
      };
    }
    ref = String(latest.id);
    refSource = "latest_op";
  }

  const external = await getOpFromRef(ref);
  if (external.isLeft()) {
    return {
      ok: false,
      error: external.getLeft().error || "Falha ao consultar a OP no JERP.",
      opRef: ref,
      refSource,
    };
  }

  const op = external.get();
  const picked = pickJerpBlisterCapacity(op.embalagens, blisterTypeId);
  if (!picked.found) {
    return {
      ok: false,
      error: `A OP ${op.numero} não tem embalagem com id ${blisterTypeId}.`,
      opRef: ref,
      refSource,
    };
  }

  return {
    ok: true,
    slots: picked.slots,
    limitPerBox: picked.limitPerBox,
    piecesPerBox: piecesPerBoxOrNull(picked.slots, picked.limitPerBox),
    opRef: ref,
    opCode: String(op.numero),
    refSource,
    packagingName: picked.name,
    differsFromGde: capacityDiffers(
      { slots: gdeSlots, limitPerBox: gdeLimitPerBox },
      { slots: picked.slots, limitPerBox: picked.limitPerBox }
    ),
  };
}

export async function updateBlisterCapacity(input: {
  blisterTypeId: number;
  userId: string;
  opRef?: string;
  update: CapacityUpdateInput;
}) {
  const parsed = validateCapacityUpdate(input.update);
  if (!parsed.ok) return parsed;

  const current = await db.blisterType.findUnique({
    where: { id: input.blisterTypeId },
    select: { id: true, slots: true, limitPerBox: true },
  });
  if (!current) throw new BlisterCapacityNotFoundError();
  if (
    current.slots !== parsed.expectedSlots ||
    current.limitPerBox !== parsed.expectedLimitPerBox
  ) {
    throw new BlisterCapacityConflictError();
  }

  const jerp = await readJerpCapacity(
    input.blisterTypeId,
    current.slots,
    current.limitPerBox,
    input.opRef
  );

  const pendingOpCount = await db.$transaction(async (tx) => {
    const updated = await tx.blisterType.updateMany({
      where: {
        id: input.blisterTypeId,
        slots: parsed.expectedSlots,
        limitPerBox: parsed.expectedLimitPerBox,
      },
      data: {
        slots: parsed.slots,
        limitPerBox: parsed.limitPerBox,
      },
    });
    if (updated.count !== 1) throw new BlisterCapacityConflictError();

    const pending = await tx.op.count({
      where: { blisterTypeId: input.blisterTypeId, status: OpStatus.PENDING },
    });

    await tx.blisterCapacityChange.create({
      data: {
        blisterTypeId: input.blisterTypeId,
        userId: input.userId,
        previousSlots: parsed.expectedSlots,
        previousLimitPerBox: parsed.expectedLimitPerBox,
        newSlots: parsed.slots,
        newLimitPerBox: parsed.limitPerBox,
        jerpSlots: jerp.ok ? jerp.slots : null,
        jerpLimitPerBox: jerp.ok ? jerp.limitPerBox : null,
        jerpOpRef: jerp.opRef,
        jerpReadError: jerp.ok ? null : jerp.error.slice(0, 500),
        pendingOpCount: pending,
      },
    });

    return pending;
  });

  return { ok: true as const, pendingOpCount };
}
