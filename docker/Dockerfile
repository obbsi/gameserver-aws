FROM amazoncorretto:8-alpine3.16

WORKDIR /server

COPY files/server.properties /server/
COPY server/ /server/
COPY scripts/init.sh /usr/local/bin/init-gameserver

RUN test -s /server/server.jar && grep -qx 'eula=true' /server/eula.txt

EXPOSE 25565/tcp 25565/udp
CMD ["/bin/sh", "/usr/local/bin/init-gameserver"]
