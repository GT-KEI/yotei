"use client";
import { useState, useTransition, type ReactNode } from "react";
import type { ActionResult } from "@/lib/form";

/** Server Action を呼ぶフォーム。エラー時も入力内容を消さずにメッセージを出す */
export function ActionForm({
  action, children, className, confirm, resetOnOk, id,
}: {
  id?: string;
  action: (fd: FormData) => Promise<ActionResult>;
  children: ReactNode;
  className?: string;
  confirm?: string;
  resetOnOk?: boolean;
}) {
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});
  const [pending, start] = useTransition();
  return (
    <form
      id={id}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const form = e.currentTarget;
        const fd = new FormData(form, (e.nativeEvent as SubmitEvent).submitter);
        start(async () => {
          const r = await action(fd);
          setMsg(r ?? {});
          if (!r?.error && resetOnOk) form.reset();
        });
      }}
    >
      {msg.error && <p className="msg error">{msg.error}</p>}
      {msg.ok && <p className="msg ok">{msg.ok}</p>}
      <fieldset disabled={pending} className="plain">
        {children}
      </fieldset>
    </form>
  );
}
