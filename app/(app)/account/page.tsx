import { requireUser } from "@/lib/auth";
import { ROLES } from "@/lib/constants";
import { changePassword } from "@/app/actions/auth";
import { ActionForm } from "@/components/ActionForm";

export default async function AccountPage() {
  const u = await requireUser();
  return (
    <div className="card narrow">
      <h1>アカウント</h1>
      <p>{u.name}（ID：{u.login_id}／{ROLES[u.role]}）</p>
      <h2>パスワード変更</h2>
      <ActionForm action={changePassword} className="form" resetOnOk>
        <label>現在のパスワード<input type="password" name="current" required autoComplete="current-password" /></label>
        <label>新しいパスワード（8文字以上）<input type="password" name="next" required minLength={8} autoComplete="new-password" /></label>
        <label>新しいパスワード（確認）<input type="password" name="confirm" required minLength={8} autoComplete="new-password" /></label>
        <button className="btn primary">変更</button>
      </ActionForm>
    </div>
  );
}
