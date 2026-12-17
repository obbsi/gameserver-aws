#!/bin/sh

# Chargement des variables d'environnement
TOKEN=${GAMESERVER_ADMIN_TOKEN:-}
ALLOW_NON_OFFICIAL=$(printenv ALLOW_NON_OFFICIAL)
IS_MAX=$(printenv IS_MAX_SLOTS)

# Écriture du token
if [ -n "${GAMESERVER_TOKEN_FILE:-}" ] && [ -n "$TOKEN" ]; then
    umask 077
    mkdir -p "$(dirname "$GAMESERVER_TOKEN_FILE")" || exit 1
    printf '%s\n' "$TOKEN" > "$GAMESERVER_TOKEN_FILE" || exit 1
    umask 022
fi

# Online mode OFF si nécessaire
if [ "$ALLOW_NON_OFFICIAL" = "true" ]; then
    sed -i 's/^online-mode=true/online-mode=false/' server.properties
fi

# Définir le nombre de slots
if [ "$IS_MAX" = "true" ]; then
    sed -i 's/^max-players=.*/max-players=50/' server.properties
else
    sed -i 's/^max-players=.*/max-players=12/' server.properties
fi

# Attente que tout soit prêt
sleep 5

# Lancer Java 8 optimisé pour Minecraft 1.8.8 sans logs Java
exec java \
  -server \
  -Xms6144M -Xmx6144M \
  -XX:+UnlockExperimentalVMOptions \
  -XX:+UnlockDiagnosticVMOptions \
  -XX:+AlwaysActAsServerClassMachine \
  -XX:+ParallelRefProcEnabled \
  -XX:+DisableExplicitGC \
  -XX:+AlwaysPreTouch \
  -XX:+AggressiveOpts \
  -XX:+UseFastAccessorMethods \
  -XX:+UseNUMA \
  -XX:+UseDynamicNumberOfGCThreads \
  -XX:+UseG1GC \
  -XX:MaxGCPauseMillis=130 \
  -XX:G1NewSizePercent=28 \
  -XX:G1HeapRegionSize=16M \
  -XX:G1ReservePercent=20 \
  -XX:G1MixedGCCountTarget=3 \
  -XX:InitiatingHeapOccupancyPercent=10 \
  -XX:SurvivorRatio=32 \
  -XX:MaxTenuringThreshold=1 \
  -XX:+PerfDisableSharedMem \
  -XX:NmethodSweepActivity=1 \
  -XX:ReservedCodeCacheSize=350M \
  -XX:-DontCompileHugeMethods \
  -XX:MaxNodeLimit=240000 \
  -XX:NodeLimitFudgeFactor=8000 \
  -XX:+UseFPUForSpilling \
  -XX:+UseCompressedOops \
  -XX:ThreadPriorityPolicy=1 \
  -XX:GCTimeRatio=99 \
  -XX:AllocatePrefetchStyle=1 \
  -jar server.jar nogui
