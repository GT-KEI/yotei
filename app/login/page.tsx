import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { login } from "@/app/actions/auth";
import { ActionForm } from "@/components/ActionForm";

export default async function LoginPage() {
  if (await getUser()) redirect("/");
  return (
    <div className="login-wrap">
      <div className="card login">
        <h1>Webスケジュール管理</h1>
        <ActionForm action={login}>
          <label>ログインID<input name="login_id" required autoComplete="username" autoFocus /></label>
          <label>パスワード<input name="password" type="password" required autoComplete="current-password" /></label>
          <button className="btn primary wide">ログイン</button>
        </ActionForm>
      </div>
    </div>
  );
}
