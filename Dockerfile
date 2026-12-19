FROM node:24-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY src ./src
ENV DB_PATH=/data/items.db
RUN mkdir /data && chown node /data
USER node
EXPOSE 3000
CMD ["node", "src/server.ts"]
