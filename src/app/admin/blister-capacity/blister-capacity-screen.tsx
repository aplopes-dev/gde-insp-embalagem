"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/components/ui/use-toast";
import {
  parsePositiveInt,
  piecesPerBoxOrNull,
} from "@/usecases/blister-capacity/capacity-values";

type SearchHit = {
  id: number;
  name: string;
  code: string;
  slots: number;
  limitPerBox: number;
};

type PendingOp = {
  code: string;
  packedBoxes: number;
  pendingBoxes: number;
  quantities: number[];
};

type HistoryRow = {
  id: string;
  createdAt: string;
  userName: string;
  userEmail: string;
  previousSlots: number;
  previousLimitPerBox: number;
  newSlots: number;
  newLimitPerBox: number;
  jerpSlots: number | null;
  jerpLimitPerBox: number | null;
  jerpOpRef: string | null;
  jerpReadError: string | null;
  pendingOpCount: number;
};

type JerpRead =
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

type Detail = {
  blister: {
    id: number;
    name: string;
    code: string;
    description: string | null;
    slots: number;
    limitPerBox: number;
    piecesPerBox: number;
  };
  products: { id: number; code: string; name: string }[];
  pendingOps: PendingOp[];
  pendingOpCount: number;
  completedOpCount: number;
  jerp: JerpRead;
  history: HistoryRow[];
};

function formatPair(slots: number | null, limitPerBox: number | null) {
  const pieces = piecesPerBoxOrNull(slots, limitPerBox);
  return {
    slots: slots ?? "—",
    limitPerBox: limitPerBox ?? "—",
    pieces: pieces ?? "—",
  };
}

export function BlisterCapacityScreen() {
  const { toast } = useToast();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [opRef, setOpRef] = useState("");
  const [newSlots, setNewSlots] = useState("");
  const [newLimitPerBox, setNewLimitPerBox] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [saving, setSaving] = useState(false);

  const nextSlots = parsePositiveInt(newSlots);
  const nextLimit = parsePositiveInt(newLimitPerBox);
  const nextPieces = piecesPerBoxOrNull(nextSlots, nextLimit);
  const sameAsGde =
    detail != null &&
    nextSlots === detail.blister.slots &&
    nextLimit === detail.blister.limitPerBox;
  const canSave =
    detail != null &&
    acknowledged &&
    nextSlots != null &&
    nextLimit != null &&
    !sameAsGde &&
    !saving;

  async function search(event?: React.FormEvent) {
    event?.preventDefault();
    setSearching(true);
    setSearched(true);
    try {
      const response = await fetch(
        `/api/admin/blister-capacity?q=${encodeURIComponent(query.trim())}`
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Erro ao procurar");
      setHits(data);
    } catch (error) {
      toast({
        title: "Erro",
        description: error instanceof Error ? error.message : "Erro ao procurar",
        variant: "destructive",
      });
    } finally {
      setSearching(false);
    }
  }

  async function openBlister(
    id: number,
    options?: { ref?: string; resetForm?: boolean }
  ) {
    setLoadingDetail(true);
    setAcknowledged(false);
    try {
      const params = new URLSearchParams();
      const ref = options?.ref?.trim();
      if (ref) params.set("opRef", ref);
      const suffix = params.toString() ? `?${params}` : "";
      const response = await fetch(`/api/admin/blister-capacity/${id}${suffix}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Erro ao carregar blister");
      setDetail(data);
      if (options?.resetForm) {
        setNewSlots("");
        setNewLimitPerBox("");
        setOpRef("");
      }
    } catch (error) {
      toast({
        title: "Erro",
        description: error instanceof Error ? error.message : "Erro ao carregar",
        variant: "destructive",
      });
    } finally {
      setLoadingDetail(false);
    }
  }

  function fillFromJerp() {
    if (!detail?.jerp.ok) return;
    if (detail.jerp.slots == null || detail.jerp.limitPerBox == null) return;
    setNewSlots(String(detail.jerp.slots));
    setNewLimitPerBox(String(detail.jerp.limitPerBox));
    setAcknowledged(false);
  }

  async function save() {
    if (!detail || nextSlots == null || nextLimit == null) return;
    setSaving(true);
    try {
      const response = await fetch(`/api/admin/blister-capacity/${detail.blister.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expectedSlots: detail.blister.slots,
          expectedLimitPerBox: detail.blister.limitPerBox,
          slots: nextSlots,
          limitPerBox: nextLimit,
          opRef: opRef.trim() || undefined,
          acknowledged: true,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 409) {
          await openBlister(detail.blister.id, { ref: opRef, resetForm: true });
        }
        throw new Error(data.error || "Erro ao gravar");
      }
      setDetail(data);
      setNewSlots("");
      setNewLimitPerBox("");
      setAcknowledged(false);
      toast({
        title: "Capacidade gravada",
        description: "O cadastro do blister no GDE foi actualizado. As OPs já criadas não foram alteradas.",
      });
    } catch (error) {
      toast({
        title: "Erro",
        description: error instanceof Error ? error.message : "Erro ao gravar",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  const gde = detail ? formatPair(detail.blister.slots, detail.blister.limitPerBox) : null;
  const jerpValues = detail?.jerp.ok
    ? formatPair(detail.jerp.slots, detail.jerp.limitPerBox)
    : null;
  const drafted = formatPair(nextSlots, nextLimit);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Procurar blister</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={search} className="flex flex-col gap-3 sm:flex-row">
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Nome, código ou id da embalagem no JERP"
              aria-label="Procurar blister"
            />
            <Button type="submit" disabled={searching || query.trim() === ""}>
              {searching ? "A procurar..." : "Procurar"}
            </Button>
          </form>
          {searched && !searching && hits.length === 0 ? (
            <p className="text-sm text-gray-600 dark:text-gray-400">Nenhum blister encontrado.</p>
          ) : null}
          {hits.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Id</TableHead>
                  <TableHead>Código</TableHead>
                  <TableHead>Nome</TableHead>
                  <TableHead>Peças / blister</TableHead>
                  <TableHead>Blisters / caixa</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {hits.map((hit) => (
                  <TableRow key={hit.id}>
                    <TableCell>{hit.id}</TableCell>
                    <TableCell className="font-mono">{hit.code}</TableCell>
                    <TableCell>{hit.name}</TableCell>
                    <TableCell>{hit.slots}</TableCell>
                    <TableCell>{hit.limitPerBox}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openBlister(hit.id, { resetForm: true })}
                      >
                        Abrir
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}
        </CardContent>
      </Card>

      {loadingDetail ? <p className="text-sm">A carregar blister...</p> : null}

      {detail && gde ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle>
                {detail.blister.name}{" "}
                <span className="font-mono text-base text-gray-500">{detail.blister.code}</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <p>
                <strong>Id da embalagem:</strong> {detail.blister.id}
              </p>
              <p>
                <strong>Descrição:</strong> {detail.blister.description || "—"}
              </p>
              <div>
                <strong>Produtos que já usaram este id:</strong>
                {detail.products.length === 0 ? (
                  <p className="text-gray-600 dark:text-gray-400">Nenhuma OP local com este blister.</p>
                ) : (
                  <ul className="mt-1 list-disc pl-5">
                    {detail.products.map((product) => (
                      <li key={product.id}>
                        {product.name} <span className="font-mono text-gray-500">({product.code})</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Capacidade</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="flex-1 space-y-1">
                  <Label htmlFor="op-ref">OP no JERP para comparar</Label>
                  <Input
                    id="op-ref"
                    value={opRef}
                    onChange={(event) => setOpRef(event.target.value)}
                    placeholder="Número ou id. Vazio usa a OP local mais recente."
                  />
                </div>
                <div className="flex items-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => openBlister(detail.blister.id, { ref: opRef })}
                    disabled={loadingDetail}
                  >
                    Consultar JERP
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={fillFromJerp}
                    disabled={
                      !detail.jerp.ok ||
                      detail.jerp.slots == null ||
                      detail.jerp.limitPerBox == null
                    }
                  >
                    Usar valores do JERP
                  </Button>
                </div>
              </div>

              {detail.jerp.ok ? (
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Leitura da OP {detail.jerp.opCode} (ref {detail.jerp.opRef}
                  {detail.jerp.refSource === "latest_op" ? ", OP local mais recente" : ""}
                  ), embalagem {detail.jerp.packagingName}. Sem gravação no JERP.
                  {detail.jerp.differsFromGde
                    ? " A capacidade informada pelo JERP é diferente da do GDE."
                    : " A capacidade informada pelo JERP coincide com a do GDE."}
                </p>
              ) : (
                <p className="text-sm text-amber-800 dark:text-amber-200">
                  Consulta ao JERP indisponível: {detail.jerp.error} A gravação no GDE continua possível.
                </p>
              )}

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <CapacityColumn
                  title="GDE agora"
                  slots={gde.slots}
                  limitPerBox={gde.limitPerBox}
                  pieces={gde.pieces}
                />
                <CapacityColumn
                  title="JERP nesta consulta"
                  slots={jerpValues?.slots ?? "—"}
                  limitPerBox={jerpValues?.limitPerBox ?? "—"}
                  pieces={jerpValues?.pieces ?? "—"}
                  highlightSlots={
                    detail.jerp.ok && detail.jerp.slots !== detail.blister.slots
                  }
                  highlightLimit={
                    detail.jerp.ok && detail.jerp.limitPerBox !== detail.blister.limitPerBox
                  }
                />
                <div className="space-y-3 rounded border border-gray-200 p-4 dark:border-gray-700">
                  <h3 className="font-semibold">Nova capacidade</h3>
                  <div className="space-y-1">
                    <Label htmlFor="new-slots">Peças por blister</Label>
                    <Input
                      id="new-slots"
                      inputMode="numeric"
                      value={newSlots}
                      onChange={(event) => {
                        setNewSlots(event.target.value);
                        setAcknowledged(false);
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="new-limit">Blisters por caixa</Label>
                    <Input
                      id="new-limit"
                      inputMode="numeric"
                      value={newLimitPerBox}
                      onChange={(event) => {
                        setNewLimitPerBox(event.target.value);
                        setAcknowledged(false);
                      }}
                    />
                  </div>
                  <p className="text-sm">
                    Peças por caixa: <strong>{drafted.pieces}</strong>
                  </p>
                  {sameAsGde ? (
                    <p className="text-sm text-amber-800 dark:text-amber-200">
                      Estes valores já são a capacidade actual do GDE.
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 text-sm md:grid-cols-3">
                <p>GDE: {gde.slots} × {gde.limitPerBox} = {gde.pieces} peças/caixa</p>
                <p>
                  JERP: {jerpValues?.slots ?? "—"} × {jerpValues?.limitPerBox ?? "—"} ={" "}
                  {jerpValues?.pieces ?? "—"} peças/caixa
                </p>
                <p>
                  Novo: {drafted.slots} × {drafted.limitPerBox} = {drafted.pieces} peças/caixa
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Impacto antes de gravar</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p>
                OPs concluídas com este blister: <strong>{detail.completedOpCount}</strong>.
                OPs pendentes: <strong>{detail.pendingOpCount}</strong>. Nenhuma é alterada.
              </p>
              {detail.pendingOps.length === 0 ? (
                <p>Não há OP pendente com este blister.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>OP</TableHead>
                      <TableHead>Caixas embaladas</TableHead>
                      <TableHead>Caixas pendentes</TableHead>
                      <TableHead>Quantity já gravada</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.pendingOps.map((op) => (
                      <TableRow key={op.code}>
                        <TableCell>{op.code}</TableCell>
                        <TableCell>{op.packedBoxes}</TableCell>
                        <TableCell>{op.pendingBoxes}</TableCell>
                        <TableCell>
                          {op.quantities.length === 0 ? "—" : op.quantities.join(", ")}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
              {detail.pendingOpCount > 0 ? (
                <p className="text-amber-800 dark:text-amber-200">
                  Concluir estas OPs pendentes antes da mudança evita misturar as duas capacidades na mesma OP.
                </p>
              ) : null}
            </CardContent>
          </Card>

          <div className="rounded-lg border border-amber-400 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100">
            <p className="mb-2 font-semibold">Leia antes de gravar</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Gravar actualiza somente BlisterType no GDE. Op, OpBox e OpBoxBlister não são alterados.</li>
              <li>
                OP já criada, embalada ou ainda pendente, continua com a quantity já gravada. Inspeção, etiqueta e apontamento usam esse número.
              </li>
              <li>OP ainda inexistente no Postgres, aberta depois da gravação, nasce com slots e limitPerBox novos.</li>
              <li>
                A consulta ao JERP é só leitura, para comparar. Esta tela não escreve a capacidade nova de volta no cadastro mestre do JERP. O apontamento da OP no JERP continua a sair da quantity já gravada na caixa, não do slots novo.
              </li>
              <li>
                Se existir OP PENDING, ela não muda. Se ficar sem caixa pendente e reconciliar o saldo com o JERP, as caixas novas dessa OP nascem com a capacidade vigente. Concluir as OPs PENDING daquele blister antes da mudança evita misturar as duas capacidades na mesma OP.
              </li>
            </ul>
            <label className="mt-4 flex items-start gap-2 font-medium">
              <input
                type="checkbox"
                className="mt-1"
                checked={acknowledged}
                onChange={(event) => setAcknowledged(event.target.checked)}
              />
              Li este aviso e confirmo a nova capacidade.
            </label>
            <div className="mt-4">
              <Button type="button" onClick={save} disabled={!canSave}>
                {saving ? "A gravar..." : "Gravar capacidade no GDE"}
              </Button>
            </div>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Histórico deste blister</CardTitle>
            </CardHeader>
            <CardContent>
              {detail.history.length === 0 ? (
                <p className="text-sm text-gray-600 dark:text-gray-400">Ainda não há alterações auditadas.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Quando</TableHead>
                      <TableHead>Quem</TableHead>
                      <TableHead>Antes</TableHead>
                      <TableHead>Depois</TableHead>
                      <TableHead>JERP na consulta</TableHead>
                      <TableHead>OPs pendentes</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.history.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell className="whitespace-nowrap text-sm">
                          {new Date(row.createdAt).toLocaleString("pt-BR")}
                        </TableCell>
                        <TableCell className="text-sm">
                          {row.userName}
                          <div className="text-gray-500">{row.userEmail}</div>
                        </TableCell>
                        <TableCell>
                          {row.previousSlots} × {row.previousLimitPerBox}
                        </TableCell>
                        <TableCell>
                          {row.newSlots} × {row.newLimitPerBox}
                        </TableCell>
                        <TableCell className="text-sm">
                          {row.jerpReadError
                            ? row.jerpReadError
                            : `${row.jerpSlots ?? "—"} × ${row.jerpLimitPerBox ?? "—"}`}
                          {row.jerpOpRef ? (
                            <div className="text-gray-500">OP {row.jerpOpRef}</div>
                          ) : null}
                        </TableCell>
                        <TableCell>{row.pendingOpCount}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}

      <p className="text-xs text-gray-500">
        O cadastro genérico em{" "}
        <Link href="/admin/database" className="underline">
          Banco de Dados
        </Link>{" "}
        não altera estas quantidades.
      </p>
    </div>
  );
}

function CapacityColumn({
  title,
  slots,
  limitPerBox,
  pieces,
  highlightSlots = false,
  highlightLimit = false,
}: {
  title: string;
  slots: number | string;
  limitPerBox: number | string;
  pieces: number | string;
  highlightSlots?: boolean;
  highlightLimit?: boolean;
}) {
  const mark = "rounded bg-amber-100 px-1 dark:bg-amber-900/50";
  return (
    <div className="space-y-2 rounded border border-gray-200 p-4 dark:border-gray-700">
      <h3 className="font-semibold">{title}</h3>
      <p>
        Peças por blister: <strong className={highlightSlots ? mark : undefined}>{slots}</strong>
      </p>
      <p>
        Blisters por caixa:{" "}
        <strong className={highlightLimit ? mark : undefined}>{limitPerBox}</strong>
      </p>
      <p>
        Peças por caixa: <strong>{pieces}</strong>
      </p>
    </div>
  );
}
