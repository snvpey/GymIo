# Build and run image for the GymIo backend (used by Render, see render.yaml at the repo root).

FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -q -B dependency:go-offline
COPY src ./src
RUN mvn -q -B -DskipTests package && cp target/*.jar app.jar

FROM eclipse-temurin:17-jre
WORKDIR /app
COPY --from=build /app/app.jar app.jar
# Render free instances have 512 MB of RAM and about 0.1 CPU.
# - MaxRAMPercentage / SerialGC / Xss: keep the memory well under 512 MB.
# - TieredStopAtLevel=1: only the fast C1 compiler. On 0.1 CPU the C2 compiler threads eat
#   most of the CPU during startup, and the start can then miss Render's 15 min port scan
#   (deploy "Timed Out" on 04/12/2026). Peak speed is a bit lower, which this API does not need.
# - spring.backgroundpreinitializer.ignore: no extra warm-up thread competing for the CPU.
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=65 -XX:+UseSerialGC -Xss512k -XX:TieredStopAtLevel=1 -Dspring.backgroundpreinitializer.ignore=true"
ENV SPRING_PROFILES_ACTIVE=prod
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
