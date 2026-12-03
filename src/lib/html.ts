/** Échappe le texte saisi par un utilisateur avant insertion dans un message Telegram (parse_mode HTML). */
export function escapeHtml(input: unknown): string {
  return String(input ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
