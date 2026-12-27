# 開発とテストの環境。Alpine は使わない（workerd が musl では動かない）。
FROM node:26-bookworm-slim AS app

# workerd（Workers のローカル実行環境）は、起動時に OS の CA 証明書を読む。
# slim には入っていないので足す。無いと「No CA certificates were loaded from the system」で起動に失敗する。
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# 依存だけを先に入れる（ソースは compose.yaml でマウントする）。
COPY package.json package-lock.json* ./
RUN npm install

# 待ち受けのアドレス（0.0.0.0）とポートは astro.config.mjs が決める
CMD ["npm", "run", "dev"]

# 画面のテスト（Playwright）の環境。ブラウザと、日本語のフォントを足す。
# ブラウザの版は、上で入れた @playwright/test の版に合わせて決まる。@playwright/test を上げたら、このイメージも作り直す（dip compose build e2e）。
FROM app AS e2e

ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN npx playwright install --with-deps --only-shell chromium \
  && apt-get install -y --no-install-recommends fonts-noto-cjk \
  && rm -rf /var/lib/apt/lists/*

CMD ["npm", "run", "test:e2e"]
