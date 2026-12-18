ARG SANDBOX_BASE_IMAGE=public.ecr.aws/docker/library/node:22-bookworm-slim
FROM ${SANDBOX_BASE_IMAGE} AS coding
RUN sed -i -e 's|deb.debian.org/debian|mirrors.aliyun.com/debian|g' -e 's|security.debian.org/debian-security|mirrors.aliyun.com/debian-security|g' /etc/apt/sources.list.d/debian.sources \
    && apt-get -o Acquire::Retries=3 update && apt-get -o Acquire::Retries=3 install -y --no-install-recommends git python3 curl ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /home/user && chown node:node /home/user
USER node
WORKDIR /home/user
EXPOSE 3000 5173 8000 8080

# Optional browser automation image. Ordinary coding and web preview use only "coding".
FROM coding AS browser
USER root
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/devcopilot-browsers
RUN npm install --prefix /opt/devcopilot-playwright @playwright/test@1.65.0 \
    && node /opt/devcopilot-playwright/node_modules/playwright/cli.js install --with-deps chromium \
    && chmod -R a+rX /opt/devcopilot-playwright /opt/devcopilot-browsers
USER node
