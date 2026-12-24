# syntax=docker/dockerfile:1
# Dedicated DSH runtime for testing dsh-submodel without touching the dev desktop install.
ARG NODE_IMAGE=node:24.22.3-bookworm-slim
FROM ${NODE_IMAGE}

ARG DSH_VERSION=0.3.0-rc.5
ENV DSH_VERSION=${DSH_VERSION} \
    DSH_HOME=/data/dsh \
    DSH_TEST_VERSION=${DSH_VERSION}

RUN npm install --global --no-audit --no-fund "@deepseek-ai/dsh@${DSH_VERSION}" \
    && npm cache clean --force \
    && test "$(dsh --version)" = "${DSH_VERSION}"

# `dsh plugin` delegates package operations to pnpm; the standalone npm install
# does not ship it (Desktop bundles its own copy).
RUN npm install --global --no-audit --no-fund pnpm@11.28.5 \
    && pnpm --version \
    && node /usr/local/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-subprocess-local/scripts/ensure-spawn-helper.mjs

WORKDIR /opt/dsh-test
COPY entrypoint.sh verify-web.mjs /opt/dsh-test/
RUN sed -i 's/\r$//' /opt/dsh-test/entrypoint.sh && chmod +x /opt/dsh-test/entrypoint.sh

VOLUME ["/data/dsh"]
EXPOSE 51880
ENTRYPOINT ["/opt/dsh-test/entrypoint.sh"]
CMD ["web"]
