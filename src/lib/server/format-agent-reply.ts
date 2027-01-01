/** Ubah Markdown sederhana dari model menjadi teks polos yang terbaca di Telegram. */
export function formatAgentReply(reply: string): string {
  let text = reply.replace(/\r\n?/g, "\n").trim();
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, "$1: $2");
  text = text.replace(/\\([*_[\]()])/g, "$1");
  text = text.replace(/\*\*([^*\n]+)\*\*/g, "$1").replace(/__([^_\n]+)__/g, "$1");
  text = text.replace(/(^|\s)\*([^*\n]+)\*(?=\s|$|[.,!?])/g, "$1$2");
  text = text.replace(/^\s*#{1,6}\s+/gm, "").replace(/^\s*[-*]\s+/gm, "• ");
  text = text.replace(/([^\s\n])[ \t]+(?=\d{1,2}\.\s+\S)/g, "$1\n\n");
  if (/\n\d{1,2}\.\s/.test(text)) {
    text = text.replace(/([.!?)])[ \t]+(?=(?:Jika|Apabila|Silakan|Ada)\b)/g, "$1\n\n");
  }
  return text.replace(/\n{3,}/g, "\n\n").trim();
}
