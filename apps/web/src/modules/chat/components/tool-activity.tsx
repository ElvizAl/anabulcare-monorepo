import { Check, ChevronDown, CircleAlert, LoaderCircle } from "lucide-react";
import type { ChatMessagePart, ChatToolPart } from "../types/chat.types";
const labels: Record<string, string> = {
  get_cat_profile: "Membaca profil kucing",
  search_diseases: "Mencari referensi kesehatan",
  get_diseases: "Memeriksa detail penyakit",
  list_cats: "Memuat daftar kucing",
  web_search: "Menelusuri web",
  update_screening_context: "Memperbarui informasi gejala",
  assess_screening_context: "Menilai informasi",
  ask_questions: "Menyiapkan pertanyaan",
};
export function ToolActivity({ parts }: { parts: ReadonlyArray<ChatMessagePart> }) {
  const tools = parts.filter((p): p is ChatToolPart => p.type === "tool");
  if (!tools.length) return null;
  const running = tools.find((t) => t.state === "running");
  const failed = tools.some((t) => t.state === "error");
  return (
    <details className="ac-tools">
      <summary>
        {running ? (
          <LoaderCircle size={15} className="animate-spin" />
        ) : failed ? (
          <CircleAlert size={15} />
        ) : (
          <Check size={15} />
        )}
        {running ? (
          (labels[running.toolName] ?? running.toolName)
        ) : (
          <span>
            {tools.length} panggilan tool ·{" "}
            <code>{[...new Set(tools.map((t) => t.toolName))].join(", ")}</code>
          </span>
        )}
        <ChevronDown size={14} />
      </summary>
      {tools.map((t) => (
        <div key={t.id}>
          <span>
            {labels[t.toolName] && (
              <>
                {labels[t.toolName]}
                <br />
              </>
            )}
            <code>{t.toolName}</code>
          </span>
          <span>
            {t.state === "error" ? "Gagal" : t.state === "running" ? "Berjalan" : "Selesai"}
          </span>
        </div>
      ))}
    </details>
  );
}
