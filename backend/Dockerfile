# Stage 1: Build & Publish
FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /src

COPY ["StockBloxFruit.Api.csproj", "./"]
RUN dotnet restore "StockBloxFruit.Api.csproj"

COPY . .
RUN dotnet publish "StockBloxFruit.Api.csproj" -c Release -o /app/publish /p:UseAppHost=false

# Stage 2: Runtime (non-root user)
FROM mcr.microsoft.com/dotnet/aspnet:9.0 AS final
WORKDIR /app

# Create writable data directory for SQLite database and WAL files
RUN mkdir -p /app/data && chown -R $APP_UID:$APP_UID /app/data

COPY --from=build /app/publish ./

USER $APP_UID

ENV ASPNETCORE_ENVIRONMENT=Production
ENV PORT=8080
ENV ConnectionStrings__DefaultConnection="Data Source=/app/data/stock_blox_fruit.db"
ENV StockPolling__IntervalSeconds=120

EXPOSE 8080

# Program.cs binds http://0.0.0.0:${PORT} automatically when ASPNETCORE_URLS is not set
ENTRYPOINT ["dotnet", "StockBloxFruit.Api.dll"]
