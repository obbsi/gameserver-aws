const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const { sendMessage } = require('./discord');
const { getTaskDetails } = require('./serverDatabase');
const MinecraftQuery = require("minecraft-query");
const { createSubdomain } = require('./dnsManager'); // ⬅️ remplacement ici
require('dotenv').config();

const checkServerReadiness = async (client, serverIp, channelId, taskArn) => {
  const task = getTaskDetails(taskArn);

  let intervalId = setInterval(() => {
    const q = new MinecraftQuery({
      host: serverIp,
      port: 25565,
      timeout: 7500,
    });

    q.fullStat().then(async () => {
      q.close();
      clearInterval(intervalId);

      setTimeout(async () => {
        const channel = await client.channels.fetch(channelId);
        if (!channel) return;

        await sendMessage(channel.id, `✅ <@${task.userId}> Votre serveur est maintenant **en ligne** pour une durée de **2 heures** !`);

        // Création du sous-domaine OVH via DNS manager centralisé
        const fullDomain = await createSubdomain(task.userId, task.token, serverIp);
        if (fullDomain) {
          await sendMessage(channel.id, `🌐 Le serveur est également accessible via \`${fullDomain}\``);
        }

        const announceButton = new ButtonBuilder()
          .setCustomId(`announce_server_${task.token}`)
          .setLabel("📢 Annoncer mon serveur")
          .setStyle(ButtonStyle.Primary);

        const stopButton = new ButtonBuilder()
          .setCustomId(`stop_server_${task.token}`)
          .setLabel("⛔ Éteindre le serveur")
          .setStyle(ButtonStyle.Danger);

        const actionRow = new ActionRowBuilder().addComponents(stopButton);

        if (process.env.DISCORD_ANNOUNCEMENT_CHANNEL_ID) {
          actionRow.addComponents(announceButton);
        }

        const embed = new EmbedBuilder()
          .setTitle("🛡️ Serveur Minecraft prêt")
          .setDescription("Votre instance est opérationnelle. Voici les informations essentielles pour rejoindre et administrer le serveur.")
          .addFields(
            { name: "🖥️ IP du serveur", value: `\`${serverIp}\``, inline: true },
            { name: "🎮 Version", value: process.env.GAMESERVER_VERSION, inline: true },
            { name: "👥 Joueurs minimum", value: process.env.GAMESERVER_MIN_REQUIRED_PLAYERS, inline: true },
            { name: "🔒 Type", value: task.typeServer === 'official' ? "Officiel" : "Non officiel (crack)", inline: true },
            { name: '\u200B', value: '\u200B' },
            ...(process.env.GAMESERVER_ADMIN_COMMAND && process.env.GAMESERVER_TOKEN_FILE
              ? [{ name: "👑 Commande admin", value: `\`${process.env.GAMESERVER_ADMIN_COMMAND} ${task.token}\`` }]
              : []),
            ...(process.env.GAMESERVER_DOCS_URL
              ? [{ name: "📘 Documentation", value: process.env.GAMESERVER_DOCS_URL }]
              : []),
            { name: "🆘 Besoin d'aide ?", value: "Mentionnez un modérateur sur ce salon." },
            { name: '\u200B', value: '\u200B' },
            { name: "👤 Demandeur", value: `<@${task.userId}>` }
          )
          .setColor(0x00b0f4)
          .setTimestamp();

        // Envoi du message et stockage de l'ID et du channelId
        const sentMsg = await channel.send({ embeds: [embed], components: [actionRow] });
        task.readyMessageId = sentMsg.id;
        task.channelId = channel.id;

      }, 60000); // délai de 1 minute
    }).catch(() => {
      q.close();
    });
  }, 1000);
};

module.exports = { checkServerReadiness };
