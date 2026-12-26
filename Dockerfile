FROM node:22-bookworm-slim
# R for run_statistics (base R + the recommended package 'foreign' for SPSS .sav files)
RUN apt-get update && apt-get install -y --no-install-recommends gosu util-linux r-base-core r-cran-foreign r-cran-survival && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY core ./core
COPY mcp ./mcp
COPY data ./data
COPY rulebook ./rulebook
COPY tools ./tools
COPY schemas ./schemas
COPY app ./app
COPY docker-start.sh ./docker-start.sh
ENV PORT=8787 NODE_ENV=production
EXPOSE 8787
ENTRYPOINT ["sh", "/app/docker-start.sh"]
CMD ["node", "--expose-gc", "--max-old-space-size=384", "mcp/server.js", "--http"]
