FROM node:20-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json activities.json ./
COPY src ./src
EXPOSE 4000
USER node
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD wget -qO- http://localhost:4000/health || exit 1
CMD ["node", "src/index.js"]
