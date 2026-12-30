// メールの送信（Resend の API）。鍵（RESEND_API_KEY）がない所（手元）では送らず、送らなかったことを返す。

/** 差出人。旧版と同じ（Resend で認証してあるドメイン） */
export const MAIL_FROM = "Beer Link <noreply@beer-link.com>";

const RESEND_ENDPOINT = "https://api.resend.com/emails";

export type Mail = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

export type MailResult = "sent" | "skipped";

/**
 * メールを 1 通送る。鍵が空なら送らない（"skipped"）。送れなかったら例外。
 * fetcher は、テストで差し替えるための引数
 */
export async function sendMail(apiKey: string | undefined, mail: Mail, fetcher: typeof fetch = fetch): Promise<MailResult> {
  if (!apiKey) {
    return "skipped";
  }
  const response = await fetcher(RESEND_ENDPOINT, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: MAIL_FROM, to: [mail.to], subject: mail.subject, text: mail.text, ...(mail.html ? { html: mail.html } : {}) }),
  });
  if (!response.ok) {
    throw new Error(`メールを送れなかった（${response.status}）`);
  }
  return "sent";
}

/** HTML のメールに、人が書いた文字を入れるときに使う */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}
