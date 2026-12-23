# Hitsu: docker build -t hitsu .
FROM rust:1-alpine AS build
RUN apk add --no-cache musl-dev gcc
WORKDIR /src
COPY hakobune hakobune
COPY vendor vendor
COPY Cargo.toml Cargo.lock ./
COPY src src
RUN cargo build --release --locked

FROM alpine:3
LABEL org.opencontainers.image.source=https://github.com/typezangetsu/hitsu org.opencontainers.image.licenses=GPL-3.0-only
RUN adduser -D -H -u 1000 hitsu && mkdir /data && chown hitsu:hitsu /data
COPY --from=build /src/target/release/hitsu /usr/local/bin/hitsu
USER hitsu
ENV HITSU_DATA=/data HITSU_ADDR=0.0.0.0:8550
VOLUME /data
EXPOSE 8550
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO /dev/null http://127.0.0.1:8550/api/v1/info || exit 1
ENTRYPOINT ["hitsu"]
