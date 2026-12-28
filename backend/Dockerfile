# The API of the live server (016). Built from the root of the repository, because global.json is there:
#   docker build --file backend/Dockerfile .
FROM mcr.microsoft.com/dotnet/sdk:11.0.101-resolute AS build
WORKDIR /src
# The packages first. They change less often than the code, so their layer is usually still there.
COPY global.json ./
COPY backend/.editorconfig backend/Directory.Build.props backend/Directory.Packages.props backend/
COPY backend/src/DarKhadija.Domain/DarKhadija.Domain.csproj backend/src/DarKhadija.Domain/
COPY backend/src/DarKhadija.Application/DarKhadija.Application.csproj backend/src/DarKhadija.Application/
COPY backend/src/DarKhadija.Infrastructure/DarKhadija.Infrastructure.csproj backend/src/DarKhadija.Infrastructure/
COPY backend/src/DarKhadija.Api/DarKhadija.Api.csproj backend/src/DarKhadija.Api/
RUN dotnet restore backend/src/DarKhadija.Api
COPY backend/src backend/src
# A developer's settings have no place on the server.
RUN dotnet publish backend/src/DarKhadija.Api --configuration Release --no-restore --output /app \
 && rm --force /app/appsettings.Development.json

FROM mcr.microsoft.com/dotnet/aspnet:11.0.1-resolute
WORKDIR /app
COPY --from=build /app ./
# Asks the way Caddy does, and bash can do it without another program in the image.
COPY infra/health/http.sh /usr/local/bin/healthy
USER $APP_UID
EXPOSE 8080
HEALTHCHECK --interval=5s --timeout=8s --start-period=60s --retries=3 CMD ["bash", "/usr/local/bin/healthy", "8080", "/health"]
# "docker run … admin migrate" adds its words to it.
ENTRYPOINT ["dotnet", "DarKhadija.Api.dll"]
