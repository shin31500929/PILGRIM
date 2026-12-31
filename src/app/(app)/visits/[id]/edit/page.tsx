import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DeleteButton } from "@/components/delete-button";
import { PageHeader } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { requireUser } from "@/lib/supabase/server";
import { photosByVisit } from "@/lib/visit-photos";
import { deleteVisit } from "../../actions";
import { VisitForm } from "../../visit-form";

export const metadata: Metadata = { title: "参拝記録を編集" };

export default async function EditVisitPage({ params }: PageProps<"/visits/[id]/edit">) {
  const { id } = await params;
  const { supabase } = await requireUser();
  const { data: visit } = await supabase
    .from("visits")
    .select(
      "id, visited_on, notes, shrine:shrines!inner(id, name), visit_photos(id, image_path, thumbnail_path)",
    )
    .eq("id", id)
    .order("created_at", { referencedTable: "visit_photos" })
    .maybeSingle();
  if (!visit) notFound();
  const photos = (await photosByVisit(supabase, [visit])).get(visit.id) ?? [];

  return (
    <>
      <PageHeader
        backHref={`/shrines/${visit.shrine.id}?tab=visits`}
        title={`${visit.shrine.name} の参拝記録`}
        actions={
          <DeleteButton
            action={deleteVisit.bind(null, visit.id)}
            confirmMessage={`${formatDate(visit.visited_on)} の参拝記録${photos.length > 0 ? `と写真 ${photos.length} 枚` : ""}を削除します。よろしいですか？`}
          />
        }
      />
      <div className="rounded-xl bg-white p-6 shadow-sm">
        <VisitForm
          shrineId={visit.shrine.id}
          visit={{ id: visit.id, visited_on: visit.visited_on, notes: visit.notes, photos }}
          defaultDate={visit.visited_on}
          cancelHref={`/shrines/${visit.shrine.id}?tab=visits`}
        />
      </div>
    </>
  );
}
