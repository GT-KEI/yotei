"use client";
import type { ButtonHTMLAttributes } from "react";

/** 押したときに確認ダイアログを出す送信ボタン */
export function ConfirmButton({ message, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { message: string }) {
  return <button {...props} onClick={(e) => { if (!window.confirm(message)) e.preventDefault(); }} />;
}
