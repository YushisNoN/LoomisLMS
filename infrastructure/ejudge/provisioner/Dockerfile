# The patch and the prebuilt /app objects belong to this Ejudge 3.14.0 build.
FROM blackav/ejudge:master@sha256:805f76b8a1043ddae97ac3b2e28a82cb5e289e419b8cf41532b27a8206907c3e
WORKDIR /app
COPY importer.patch /tmp/importer.patch
RUN sed -i 's/\r$//' /tmp/importer.patch && git apply /tmp/importer.patch && \
    make -W bin/ej-import-contest.c ej-import-contest && \
    install -m 0755 ej-import-contest /opt/ejudge/libexec/ejudge/bin/ej-import-contest
