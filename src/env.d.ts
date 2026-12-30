// Astro の型の追加。

declare namespace App {
  interface Locals {
    /** 管理画面（/admin）に入った人。src/middleware.ts が入れる */
    adminUser?: import("#/lib/access.ts").AccessUser;
    /** ログインしている会員。していなければ null。src/middleware.ts が入れる */
    user: import("#/lib/auth.ts").SessionUser | null;
  }
}
