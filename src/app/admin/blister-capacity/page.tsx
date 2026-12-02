import { getServerSession } from "next-auth";
import { authOptions } from "@/libs/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BlisterCapacityScreen } from "./blister-capacity-screen";

export const dynamic = "force-dynamic";

export default async function BlisterCapacityPage() {
  const session = await getServerSession(authOptions);
  const user = session?.user as { role?: string } | undefined;

  if (!user || user.role !== "SUPERVISOR") {
    redirect("/");
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <div className="mx-auto max-w-7xl p-6">
        <div className="mb-8 flex items-center gap-4">
          <Link
            href="/admin"
            className="flex items-center gap-2 rounded border border-gray-300 px-3 py-2 text-gray-900 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-100 dark:hover:bg-gray-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar
          </Link>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">
            Capacidade do blister
          </h1>
        </div>
        <div className="mb-6 rounded-lg border border-blue-200 bg-blue-50 p-4 dark:border-blue-800 dark:bg-blue-900/20">
          <p className="text-sm text-blue-800 dark:text-blue-200">
            Esta alteração vale para OPs que ainda não existem no Postgres. Caixas já gravadas
            continuam com a quantity da altura em que a OP foi aberta.
          </p>
        </div>
        <BlisterCapacityScreen />
      </div>
    </div>
  );
}
