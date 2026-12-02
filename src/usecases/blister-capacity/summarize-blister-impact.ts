export type ImpactBox = {
  packedAt: Date | string | null;
  quantities: number[];
};

export type ImpactOp = {
  code: string;
  status: "PENDING" | "COMPLETED";
  product: { id: number; code: string; name: string };
  boxes: ImpactBox[];
};

export type PendingOpImpact = {
  code: string;
  packedBoxes: number;
  pendingBoxes: number;
  quantities: number[];
};

export type BlisterImpactSummary = {
  products: { id: number; code: string; name: string }[];
  pendingOps: PendingOpImpact[];
  pendingOpCount: number;
  completedOpCount: number;
};

export function summarizeBlisterImpact(ops: ImpactOp[]): BlisterImpactSummary {
  const productsById = new Map<number, { id: number; code: string; name: string }>();
  const pendingOps: PendingOpImpact[] = [];
  let completedOpCount = 0;

  for (const op of ops) {
    productsById.set(op.product.id, op.product);
    if (op.status === "COMPLETED") {
      completedOpCount += 1;
      continue;
    }

    const quantities = new Set<number>();
    let packedBoxes = 0;
    let pendingBoxes = 0;
    for (const box of op.boxes) {
      if (box.packedAt != null) packedBoxes += 1;
      else pendingBoxes += 1;
      for (const quantity of box.quantities) quantities.add(quantity);
    }

    pendingOps.push({
      code: op.code,
      packedBoxes,
      pendingBoxes,
      quantities: Array.from(quantities).sort((left, right) => left - right),
    });
  }

  return {
    products: Array.from(productsById.values()).sort((left, right) =>
      left.name.localeCompare(right.name, "pt")
    ),
    pendingOps,
    pendingOpCount: pendingOps.length,
    completedOpCount,
  };
}
