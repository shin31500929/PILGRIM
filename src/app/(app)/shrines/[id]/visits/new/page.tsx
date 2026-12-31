import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShrineThumb } from "@/components/shrine-row";
import { PageHeader } from "@/components/ui";
import { SHRINE_KIND_LABELS, todayInJapan } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";
import { createVisit } from "../../../../visits/actions";
import { VisitForm } from "../../../../visits/visit-form";

export const metadata: Metadata = { title: "参拝を記録" };

export default async function NewVisitPage({ params }: PageProps<"/shrines/[id]/visits/new">) {
  const { id } = await params;
  const { supabase } = await requireUser();
  const { data: shrine } = await supabase
    .from("shrines")
    .select("id, name, kind, prefecture")
    .eq("id", id)
    .maybeSingle();
  if (!shrine) notFound();

  return (
    <>
      <PageHeader title="参拝を記録" backHref={`/shrines/${shrine.id}`} />
      <div className="space-y-6 rounded-xl bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <ShrineThumb kind={shrine.kind} />
          <div className="min-w-0">
            <p className="font-medium text-stone-900">{shrine.name}</p>
            <p className="text-sm text-stone-500">
              {[shrine.prefecture, SHRINE_KIND_LABELS[shrine.kind]].filter(Boolean).join("・")}
            </p>
          </div>
        </div>
        <VisitForm
          action={createVisit.bind(null, shrine.id)}
          defaultDate={todayInJapan()}
          submitLabel="保存する"
          cancelHref={`/shrines/${shrine.id}`}
        />
      </div>
    </>
  );
}
