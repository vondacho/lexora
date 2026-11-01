# Lexora: one image running the API and its Angular front end (one jar, one port).
#
#   docker build -t lexora .
#   docker run -p 8080:8080 -e LEXORA_DB_HOST=... -e LEXORA_DB_NAME=... -e LEXORA_DB_USER=... -e LEXORA_DB_PASSWORD=... \
#              -v /etc/lexora:/etc/lexora:ro -e LEXORA_BRANDING_LOGO=file:/etc/lexora/logo.svg lexora
#
# Settings are the environment variables of the README (database, branding, documents, QR-bill).

# ----- build: Maven builds the front end with its own Node (downloaded by the build), then the jar -------------------
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
# dependencies first, so that a code change does not download them again
COPY pom.xml .
COPY lexora-domain/pom.xml lexora-domain/
COPY lexora-application/pom.xml lexora-application/
COPY lexora-frontend/pom.xml lexora-frontend/
COPY lexora-infrastructure/pom.xml lexora-infrastructure/
RUN mvn -B -q dependency:go-offline -Dfrontend.skip=true || true
COPY . .
RUN mvn -B package -DskipTests

# ----- run ---------------------------------------------------------------------------------------------------------------
FROM eclipse-temurin:21-jre
RUN useradd --system --uid 10001 --home-dir /app lexora
WORKDIR /app
COPY --from=build /src/lexora-infrastructure/target/lexora.jar lexora.jar
USER lexora
EXPOSE 8080
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75"
ENTRYPOINT ["java", "-jar", "/app/lexora.jar"]
