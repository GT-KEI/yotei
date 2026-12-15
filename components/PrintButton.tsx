"use client";

/** 印刷画面を開くボタン（送信先で「PDF に保存」を選ぶ）。fileName は PDF の初期ファイル名になる */
export function PrintButton({ fileName, disabled }: { fileName: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      className="btn"
      disabled={disabled}
      title="印刷画面を開きます。PDF にするときは送信先で「PDF に保存」を選んでください"
      onClick={() => {
        const title = document.title;
        window.addEventListener("afterprint", () => { document.title = title; }, { once: true });
        document.title = fileName;
        window.print();
      }}
    >印刷</button>
  );
}
