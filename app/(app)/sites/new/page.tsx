import { canBilling, requireEditor } from "@/lib/auth";
import { today } from "@/lib/dates";
import { SiteForm } from "@/components/SiteForm";

export default async function NewSitePage() {
  const u = await requireEditor();
  const d = today();
  return (
    <div className="card narrow">
      <h1>新規現場</h1>
      <p className="hint">保存すると、工法に応じた手配項目とスケジュールの予定（施工または調査）が自動で作成されます。</p>
      <SiteForm
        billingOk={canBilling(u)}
        site={{ branch: "山形営業所", name: "", contractor: "", contractor_person: "", method_id: null, spec: "", start_date: d, days: 1,
          end_date: d, end_date_manual: false, billing_cutoff: "", notes: "", status: "準備中", event_category: "施工" }}
      />
    </div>
  );
}
