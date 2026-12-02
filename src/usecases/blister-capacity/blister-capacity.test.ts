import { parsePositiveInt, validateCapacityUpdate, blisterSearchWhere } from "./capacity-values";
import { pickJerpBlisterCapacity } from "./pick-jerp-blister-capacity";
import { summarizeBlisterImpact } from "./summarize-blister-impact";

describe("validateCapacityUpdate", () => {
  const base = {
    expectedSlots: 10,
    expectedLimitPerBox: 5,
    slots: 12,
    limitPerBox: 5,
    acknowledged: true,
  };

  it("aceita inteiros novos maiores que zero diferentes do valor mostrado", () => {
    const result = validateCapacityUpdate(base);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.slots).toBe(12);
      expect(result.limitPerBox).toBe(5);
    }
  });

  it("aceita capacidade actual zero, desde que o valor novo seja positivo", () => {
    const result = validateCapacityUpdate({
      ...base,
      expectedSlots: 0,
      expectedLimitPerBox: 0,
    });
    expect(result.ok).toBe(true);
  });

  it("recusa gravar sem a confirmação do aviso", () => {
    const result = validateCapacityUpdate({ ...base, acknowledged: false });
    expect(result.ok).toBe(false);
  });

  it("recusa zero, decimal e texto na quantidade nova", () => {
    expect(validateCapacityUpdate({ ...base, slots: 0 }).ok).toBe(false);
    expect(validateCapacityUpdate({ ...base, slots: 10.5 }).ok).toBe(false);
    expect(validateCapacityUpdate({ ...base, limitPerBox: "2a" }).ok).toBe(false);
    expect(parsePositiveInt("08")).toBeNull();
  });

  it("recusa gravar a mesma capacidade que a tela mostrou", () => {
    const result = validateCapacityUpdate({ ...base, slots: 10, limitPerBox: 5 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(400);
  });
});

describe("blisterSearchWhere", () => {
  it("procura por nome, código e id numérico", () => {
    const where = blisterSearchWhere(" 42 ");
    expect(where).toEqual({
      OR: [
        { name: { contains: "42", mode: "insensitive" } },
        { code: { contains: "42", mode: "insensitive" } },
        { id: 42 },
      ],
    });
  });

  it("não inclui id quando o termo não é inteiro", () => {
    const where = blisterSearchWhere("BLISTER_9");
    expect(where?.OR).toHaveLength(2);
  });
});

describe("pickJerpBlisterCapacity", () => {
  it("lê slots e limitePorCaixa da embalagem com o mesmo id", () => {
    const picked = pickJerpBlisterCapacity(
      [
        { id: 7, nome: "Tampa", slots: 2, limitePorCaixa: 3 },
        { id: 9, nome: "Blister peça", slots: 12, limitePorCaixa: 4 },
      ],
      9
    );
    expect(picked).toEqual({
      found: true,
      name: "Blister peça",
      slots: 12,
      limitPerBox: 4,
    });
  });

  it("trata ausência e zero como capacidade não informada", () => {
    const picked = pickJerpBlisterCapacity(
      [{ id: 9, nome: "Blister", slots: 0 }],
      9
    );
    expect(picked).toEqual({
      found: true,
      name: "Blister",
      slots: null,
      limitPerBox: null,
    });
  });
});

describe("summarizeBlisterImpact", () => {
  it("separa OPs pendentes, quantities gravadas e a contagem de concluídas", () => {
    const summary = summarizeBlisterImpact([
      {
        code: "100",
        status: "PENDING",
        product: { id: 1, code: "PROD_1", name: "Peça A" },
        boxes: [
          { packedAt: new Date(), quantities: [10, 10] },
          { packedAt: null, quantities: [10, 4] },
        ],
      },
      {
        code: "90",
        status: "COMPLETED",
        product: { id: 1, code: "PROD_1", name: "Peça A" },
        boxes: [{ packedAt: new Date(), quantities: [10] }],
      },
      {
        code: "80",
        status: "COMPLETED",
        product: { id: 2, code: "PROD_2", name: "Peça B" },
        boxes: [],
      },
    ]);

    expect(summary.completedOpCount).toBe(2);
    expect(summary.pendingOpCount).toBe(1);
    expect(summary.pendingOps).toEqual([
      {
        code: "100",
        packedBoxes: 1,
        pendingBoxes: 1,
        quantities: [4, 10],
      },
    ]);
    expect(summary.products.map((product) => product.name)).toEqual(["Peça A", "Peça B"]);
  });
});
