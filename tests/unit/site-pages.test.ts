// sitemap.xml・robots.txt（src/lib/sitemap.ts）、メール（src/lib/mail.ts）、お問い合わせ（src/lib/contact.ts）。

import { describe, expect, it } from "vitest";
import { CONTACT_LIMITS, contactAdminMail, contactReceiptMail, parseContactForm } from "#/lib/contact.ts";
import { escapeHtml, MAIL_FROM, sendMail } from "#/lib/mail.ts";
import { robotsTxt, sitemapXml } from "#/lib/sitemap.ts";

describe("sitemap.xml", () => {
  it("本番の URL にして、更新日を付ける。& は逃がす", () => {
    const xml = sitemapXml([{ path: "/" }, { path: "/beers?a=1&b=2", lastModified: new Date("2025-01-02T03:04:05Z") }]);
    expect(xml).toContain("<url><loc>https://beer-link.com/</loc></url>");
    expect(xml).toContain("<url><loc>https://beer-link.com/beers?a=1&#38;b=2</loc><lastmod>2025-01-02T03:04:05.000Z</lastmod></url>");
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
  });
});

describe("robots.txt", () => {
  it("本番は開けて、管理画面と会員の画面だけ閉じる。sitemap の場所を書く", () => {
    const text = robotsTxt("production");
    expect(text).toContain("Allow: /");
    expect(text).toContain("Disallow: /admin/");
    expect(text).toContain("Disallow: /mypage/");
    expect(text).toContain("Sitemap: https://beer-link.com/sitemap.xml");
  });

  it("検証用と手元は、全部を閉じる", () => {
    expect(robotsTxt("staging")).toBe("User-agent: *\nDisallow: /\n");
    expect(robotsTxt("local")).toBe("User-agent: *\nDisallow: /\n");
  });
});

describe("メールの送信", () => {
  const mail = { to: "to@example.com", subject: "件名", text: "本文" };

  it("鍵がなければ送らない", async () => {
    let called = false;
    const fetcher = (async () => {
      called = true;
      return new Response("{}");
    }) as typeof fetch;
    expect(await sendMail("", mail, fetcher)).toBe("skipped");
    expect(await sendMail(undefined, mail, fetcher)).toBe("skipped");
    expect(called).toBe(false);
  });

  it("鍵があれば、Resend に送る", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fetcher = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response("{}");
    }) as typeof fetch;
    expect(await sendMail("key", { ...mail, html: "<p>本文</p>" }, fetcher)).toBe("sent");
    expect(calls[0]?.url).toBe("https://api.resend.com/emails");
    expect(new Headers(calls[0]?.init.headers).get("Authorization")).toBe("Bearer key");
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      from: MAIL_FROM,
      to: ["to@example.com"],
      subject: "件名",
      text: "本文",
      html: "<p>本文</p>",
    });
  });

  it("断られたら例外", async () => {
    const fetcher = (async () => new Response("no", { status: 422 })) as typeof fetch;
    await expect(sendMail("key", mail, fetcher)).rejects.toThrow("422");
  });

  it("HTML に入れる文字は逃がす", () => {
    expect(escapeHtml(`<a href="x">&'`)).toBe("&#60;a href=&#34;x&#34;&#62;&#38;&#39;");
  });
});

describe("お問い合わせの入力", () => {
  const form = (values: Record<string, string>) => {
    const data = new FormData();
    for (const [name, value] of Object.entries({ name: "山田", email: "a@example.com", subject: "件名", message: "本文", ...values })) {
      data.set(name, value);
    }
    return data;
  };

  it("前後の空白を取って受ける", () => {
    expect(parseContactForm(form({ name: "  山田 太郎 " }))).toEqual({
      ok: true,
      input: { name: "山田 太郎", email: "a@example.com", subject: "件名", message: "本文" },
    });
  });

  it("空の欄、長すぎる欄、形の違うメールアドレスは断り、入力は返す", () => {
    expect(parseContactForm(form({ name: "  " }))).toMatchObject({ ok: false, error: "お名前を入力してください" });
    expect(parseContactForm(form({ message: "" }))).toMatchObject({ ok: false, error: "お問い合わせ内容を入力してください" });
    expect(parseContactForm(form({ subject: "あ".repeat(CONTACT_LIMITS.subject + 1) }))).toMatchObject({
      ok: false,
      error: "件名は200文字以内で入力してください",
    });
    expect(parseContactForm(form({ email: "not-an-address" }))).toMatchObject({
      ok: false,
      error: "メールアドレスの形式が正しくありません",
      values: { name: "山田", email: "not-an-address" },
    });
  });

  it("人には見えない欄が埋まっていたら、機械からの送信とみなす", () => {
    expect(parseContactForm(form({ website: "https://spam.example.com" }))).toEqual({ ok: false, trapped: true });
  });

  it("受け付けのメールは、名前を逃がして入れる。管理者への知らせには、中身を書かない", () => {
    const receipt = contactReceiptMail({ name: "<b>山田</b>", email: "a@example.com" });
    expect(receipt.to).toBe("a@example.com");
    expect(receipt.text).toContain("<b>山田</b> 様");
    expect(receipt.html).toContain("&#60;b&#62;山田&#60;/b&#62; 様");
    expect(receipt.html).not.toContain("<b>山田</b>");
    const admin = contactAdminMail("admin@example.com");
    expect(admin.text).toContain("https://beer-link.com/admin/contacts");
    expect(admin.text).not.toContain("山田");
  });
});
