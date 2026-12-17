const MinecraftQuery = require("minecraft-query");
const { EmbedBuilder } = require("discord.js");
const { getLocalDatabase } = require('../services/serverDatabase');
const { sendMessage } = require('../services/discord');
const { killServer } = require('../services/killServer');

require('dotenv').config();

let serversWarningList = {};

function addWarning(serverIp) {
    serversWarningList[serverIp] = (serversWarningList[serverIp] || 0) + 1;
}

function getWarnings(serverIp) {
    if (serversWarningList[serverIp] === undefined) {
        serversWarningList[serverIp] = -1;
        return -1;
    }
    return serversWarningList[serverIp];
}

function watchServersMinPlayers() {
    return setInterval(async () => {
        const localDatabase = getLocalDatabase();

        for (let taskArn in localDatabase) {
            const task = localDatabase[taskArn];
            const { publicIpAddress: serverIp, channelId, userId } = task;

            try {
                const q = new MinecraftQuery({
                    host: serverIp,
                    port: 25565,
                    timeout: 7500,
                });

                q.fullStat().then(async (data) => {
                    try { q.close(); } catch (_) {}

                    const currentPlayers = data.online_players;
                    const currentWarnings = getWarnings(serverIp);
                    const maxWarnings = parseInt(process.env.GAMESERVER_MIN_REQUIRED_PLAYERS_WARNING_COUNT);
                    const minPlayers = parseInt(process.env.GAMESERVER_MIN_REQUIRED_PLAYERS);

                    if (currentPlayers < minPlayers) {
                        addWarning(serverIp);
                        if (currentWarnings === -1) return;

                        const embed = new EmbedBuilder()
                            .setTitle(`⚠️ Avertissement ${currentWarnings + 1}/${maxWarnings}`)
                            .setDescription([
                                `**Le serveur n'a pas atteint le nombre minimum de joueurs requis.**`,
                                `👤 Hôte : <@${userId}>`,
                                `🎮 Joueurs : **${currentPlayers}/${minPlayers}**`,
                                `🔗 IP : \`${serverIp}\``
                            ].join("\n"))
                            .setColor(0xf1c40f)
                            .setFooter({ text: "Minecraft • Suivi automatique" })
                            .setTimestamp();

                        await sendMessage(channelId, { embeds: [embed] });
                    }

                    if (currentWarnings + 1 >= maxWarnings) {
                        const stopEmbed = new EmbedBuilder()
                            .setTitle("🛑 Serveur arrêté automatiquement")
                            .setDescription([
                                `Le serveur **${serverIp}** n'a pas atteint le seuil de joueurs après ${maxWarnings} avertissements.`,
                                `👤 Hôte : <@${userId}>`
                            ].join("\n"))
                            .setColor(0xe74c3c)
                            .setFooter({ text: "Minecraft • Arrêt automatique" })
                            .setTimestamp();

                        await sendMessage(channelId, { embeds: [stopEmbed] });
                        killServer(taskArn);
                    }

                }).catch(() => {
                    try { q.close(); } catch (_) {}
                });

            } catch (_) {}
        }
    }, parseInt(process.env.GAMESERVER_MIN_REQUIRED_PLAYERS_WARNING_DURATION));
}

module.exports = { watchServersMinPlayers };
