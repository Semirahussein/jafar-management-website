# Multi-stage build: compile with Maven, run on a slim JRE.
FROM maven:3.9-eclipse-temurin-25 AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -q -B dependency:go-offline
COPY src ./src
RUN mvn -q -B -DskipTests package

FROM eclipse-temurin:25-jre
WORKDIR /app

# curl is needed for HEALTHCHECK; the base image doesn't ship it.
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/*

RUN groupadd --system jafar && useradd --system --gid jafar --no-create-home jafar
COPY --from=build /app/target/*.jar app.jar
RUN chown jafar:jafar app.jar
USER jafar

EXPOSE 8080

# MaxRAMPercentage lets the JVM size its heap from the container's memory
# limit (set via `docker run -m` / Compose `mem_limit`) instead of the host's
# full memory, which is what -Xmx would otherwise see inside a container.
ENV JAVA_OPTS="-XX:MaxRAMPercentage=75.0"

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD curl -fs http://localhost:8080/api/health || exit 1

ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar app.jar"]
