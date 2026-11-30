FROM mcr.microsoft.com/playwright:v1.64.1-noble
WORKDIR /app
RUN npm install --global pnpm@10.33.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/spec/package.json packages/spec/vite.config.ts packages/spec/tsconfig.json packages/spec/LICENSE ./packages/spec/
COPY packages/spec/src/ ./packages/spec/src/
COPY packages/documents/package.json packages/documents/vite.config.ts packages/documents/tsconfig.json packages/documents/LICENSE ./packages/documents/
COPY packages/documents/src/ ./packages/documents/src/
COPY apps/report-worker/package.json apps/report-worker/server.mjs apps/report-worker/render.mjs apps/report-worker/validation.mjs apps/report-worker/report-notes.mjs apps/report-worker/lifecycle.mjs ./apps/report-worker/
COPY aibyters_charts/public/vendor/aibyters-charts.js aibyters_charts/public/vendor/aibyters-charts.css aibyters_charts/public/vendor/aibyters-theme.css ./aibyters_charts/public/vendor/
RUN pnpm install --frozen-lockfile && pnpm --filter @aibyters/documents build && chown -R root:root /app && chmod -R a-w /app
USER pwuser
ENV NODE_ENV=production AIBYTERS_REPORT_BIND=0.0.0.0
EXPOSE 8790
CMD ["node", "apps/report-worker/server.mjs"]
