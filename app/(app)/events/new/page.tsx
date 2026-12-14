import { requireEditor } from "@/lib/auth";
import { isDate, today } from "@/lib/dates";
import { CATEGORIES } from "@/lib/constants";
import { EventForm } from "@/components/EventForm";

export default async function NewEventPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const u = await requireEditor();
  const sp = await searchParams;
  const date = isDate(sp.date) ? sp.date : today();
  const category = (CATEGORIES as readonly string[]).includes(sp.category) ? sp.category : "打合せ他";
  return (
    <div className="card narrow">
      <h1>予定の登録</h1>
      <EventForm
        back={sp.back}
        ev={{
          start_date: date, end_date: date, start_time: "", category, title: sp.title ?? "",
          site_id: sp.site ? Number(sp.site) : null, visibility: "all", notes: "", assignees: [u.id],
        }}
      />
    </div>
  );
}
