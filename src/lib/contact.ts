// お問い合わせフォームの入力の確かめと、送るメールの文面。文面は旧版のまま。

import { escapeHtml, type Mail } from "#/lib/mail.ts";
import { SITE_NAME, SITE_TAGLINE, SITE_URL } from "#/lib/site.ts";

export const CONTACT_LIMITS = { name: 100, email: 254, subject: 200, message: 5000 } as const;

export type ContactInput = { name: string; email: string; subject: string; message: string };

const FIELD_LABELS: Record<keyof ContactInput, string> = {
  name: "お名前",
  email: "メールアドレス",
  subject: "件名",
  message: "お問い合わせ内容",
};

/** 人には見えない欄の名前。ここに何か入っていたら、機械からの送信とみなす */
export const CONTACT_TRAP_FIELD = "website";

export type ContactFormResult =
  | { ok: true; input: ContactInput }
  /** 入力に不備がある。values は、フォームに戻す値 */
  | { ok: false; error: string; values: ContactInput }
  /** 機械からの送信。保存せずに、送れたように見せる */
  | { ok: false; trapped: true };

const text = (form: FormData, name: string): string => {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
};

export function parseContactForm(form: FormData): ContactFormResult {
  if (text(form, CONTACT_TRAP_FIELD)) {
    return { ok: false, trapped: true };
  }
  const values: ContactInput = {
    name: text(form, "name"),
    email: text(form, "email"),
    subject: text(form, "subject"),
    message: text(form, "message"),
  };
  for (const key of ["name", "email", "subject", "message"] as const) {
    if (!values[key]) {
      return { ok: false, error: `${FIELD_LABELS[key]}を入力してください`, values };
    }
    if (values[key].length > CONTACT_LIMITS[key]) {
      return { ok: false, error: `${FIELD_LABELS[key]}は${CONTACT_LIMITS[key]}文字以内で入力してください`, values };
    }
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
    return { ok: false, error: "メールアドレスの形式が正しくありません", values };
  }
  return { ok: true, input: values };
}

const FOOTER = `---
${SITE_NAME} - ${SITE_TAGLINE}
${SITE_URL}`;

/** 管理者に届く知らせ。中身は書かない（管理画面で読む） */
export function contactAdminMail(to: string): Mail {
  return {
    to,
    subject: `[${SITE_NAME}] 新しいお問い合わせがありました`,
    text: `新しいお問い合わせがありました。

管理画面から内容を確認してください。
${SITE_URL}/admin/contacts

${FOOTER}

※ このメールは送信専用です。
`,
  };
}

/** 送った人に届く、受け付けの知らせ */
export function contactReceiptMail(input: Pick<ContactInput, "name" | "email">): Mail {
  const thanks = `この度は${SITE_NAME}へお問い合わせいただき、ありがとうございます。`;
  const notice = "お問い合わせ内容は確認させていただきますが、個人運営のサイトのため、ご返信できない場合がございます。あらかじめご了承ください。";
  const mistaken =
    "※ このメールに心当たりがない場合は、第三者が誤ってあなたのメールアドレスを入力した可能性があります。その場合は、このメールを無視していただいて問題ございません。";
  const noReply = "※ このメールは送信専用です。ご返信いただいても対応できませんのでご了承ください。";
  return {
    to: input.email,
    subject: `[${SITE_NAME}] お問い合わせを受け付けました`,
    text: `${input.name} 様

${thanks}

${notice}

${mistaken}

${FOOTER}

${noReply}
`,
    html: `
<div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; color: #333;">
  <h2 style="color: #d97706;">お問い合わせを受け付けました</h2>
  <p>${escapeHtml(input.name)} 様</p>
  <p>${thanks}</p>
  <p>${notice}</p>
  <p style="color: #666; font-size: 14px;">${mistaken}</p>
  <hr style="border: none; border-top: 1px solid #e5e5e5; margin: 32px 0;">
  <p style="color: #666; font-size: 12px;">
    ${SITE_NAME} - ${SITE_TAGLINE}<br>
    <a href="${SITE_URL}" style="color: #d97706;">${SITE_URL}</a><br><br>
    ${noReply}
  </p>
</div>
`,
  };
}
