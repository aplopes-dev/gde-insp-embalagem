import { parsePositiveInt } from "./capacity-values";

export type JerpPackagingCapacity = {
  id: number;
  nome: string;
  slots?: number;
  limitePorCaixa?: number;
};

export type PickedJerpBlisterCapacity =
  | { found: false }
  | {
      found: true;
      name: string;
      slots: number | null;
      limitPerBox: number | null;
    };

export function pickJerpBlisterCapacity(
  embalagens: ReadonlyArray<JerpPackagingCapacity>,
  blisterTypeId: number
): PickedJerpBlisterCapacity {
  const match = embalagens.find((embalagem) => embalagem.id === blisterTypeId);
  if (!match) return { found: false };

  return {
    found: true,
    name: match.nome,
    slots: parsePositiveInt(match.slots),
    limitPerBox: parsePositiveInt(match.limitePorCaixa),
  };
}
