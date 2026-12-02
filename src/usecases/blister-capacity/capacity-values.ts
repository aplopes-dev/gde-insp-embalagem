export function parseNonNegativeInt(value: unknown): number | null {
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value) || value < 0) return null;
    return value;
  }
  if (typeof value === "string" && /^(0|[1-9]\d*)$/.test(value.trim())) {
    const parsed = Number(value.trim());
    if (Number.isSafeInteger(parsed) && parsed >= 0) return parsed;
  }
  return null;
}

export function parsePositiveInt(value: unknown): number | null {
  const parsed = parseNonNegativeInt(value);
  if (parsed == null || parsed <= 0) return null;
  return parsed;
}

export function piecesPerBox(slots: number, limitPerBox: number): number {
  return slots * limitPerBox;
}

export function piecesPerBoxOrNull(
  slots: number | null,
  limitPerBox: number | null
): number | null {
  if (slots == null || limitPerBox == null) return null;
  return piecesPerBox(slots, limitPerBox);
}

export type CapacityPair = {
  slots: number | null;
  limitPerBox: number | null;
};

export function capacityDiffers(left: CapacityPair, right: CapacityPair): boolean {
  return left.slots !== right.slots || left.limitPerBox !== right.limitPerBox;
}

export type CapacityUpdateInput = {
  expectedSlots: unknown;
  expectedLimitPerBox: unknown;
  slots: unknown;
  limitPerBox: unknown;
  acknowledged: unknown;
};

export type ValidCapacityUpdate = {
  ok: true;
  expectedSlots: number;
  expectedLimitPerBox: number;
  slots: number;
  limitPerBox: number;
};

export type InvalidCapacityUpdate = {
  ok: false;
  status: 400;
  error: string;
};

export function validateCapacityUpdate(
  input: CapacityUpdateInput
): ValidCapacityUpdate | InvalidCapacityUpdate {
  if (input.acknowledged !== true) {
    return {
      ok: false,
      status: 400,
      error: "Confirme que leu o aviso antes de gravar.",
    };
  }

  const expectedSlots = parseNonNegativeInt(input.expectedSlots);
  const expectedLimitPerBox = parseNonNegativeInt(input.expectedLimitPerBox);
  const slots = parsePositiveInt(input.slots);
  const limitPerBox = parsePositiveInt(input.limitPerBox);

  if (
    expectedSlots == null ||
    expectedLimitPerBox == null ||
    slots == null ||
    limitPerBox == null
  ) {
    return {
      ok: false,
      status: 400,
      error: "Peças por blister e blisters por caixa têm de ser inteiros maiores que zero.",
    };
  }

  if (slots === expectedSlots && limitPerBox === expectedLimitPerBox) {
    return {
      ok: false,
      status: 400,
      error: "A nova capacidade é igual à capacidade actual do GDE.",
    };
  }

  return {
    ok: true,
    expectedSlots,
    expectedLimitPerBox,
    slots,
    limitPerBox,
  };
}

export function blisterSearchWhere(query: string) {
  const term = query.trim();
  if (!term) return null;

  const or: Array<Record<string, unknown>> = [
    { name: { contains: term, mode: "insensitive" } },
    { code: { contains: term, mode: "insensitive" } },
  ];

  if (/^\d+$/.test(term)) {
    const id = Number(term);
    if (Number.isSafeInteger(id)) or.push({ id });
  }

  return { OR: or };
}
