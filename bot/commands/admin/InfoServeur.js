const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
require('dotenv').config();

module.exports = {
  data: new SlashCommandBuilder()
    .setName('infos-serveur')
    .setDescription("📘 (Admin uniquement) Envoie un message explicatif pour les joueurs"),

  async execute(interaction) {
    const isAdmin = interaction.member.roles.cache.has(process.env.DISCORD_ADMIN_ROLE_ID);
    const isOwner = interaction.user.id === process.env.DISCORD_SERVER_OWNER_ID;

    if (!isAdmin && !isOwner) {
      await interaction.reply({ content: "🚫 Cette commande est réservée aux administrateurs ou au propriétaire du serveur.", ephemeral: true });
      return;
    }

    const embed = new EmbedBuilder()
      .setTitle("Lancer un serveur Minecraft")
      .setDescription(
        `Tu as tes tickets ? Parfait ! Voici comment créer ton propre serveur Minecraft 👇\n\n` +
        `・ **✅ Étapes à suivre :**\n\n` +
        `1️⃣ Utilise la commande \`/create-host\` dans ce serveur.\n\n` +
        `2️⃣ Choisis le **nombre de slots** :\n` +
        `   └ 👶 *Moins de 12 joueurs* → consomme un **ticket mini**\n` +
        `   └ 👨‍👩‍👧‍👦 *Plus de 12 joueurs* → consomme un **ticket max**\n\n` +
        `3️⃣ Choisis le **mode d'authentification** :\n` +
        `   └ 🌍 *Non officiel* (crack autorisé)\n` +
        `   └ 🛡️ *Officiel* (compte premium requis)\n\n` +
        `   └ Tu auras accès à un **salon privé** avec l’adresse du serveur et un bouton pour l’arrêter.`
      )
      .setColor(0x00b0f4)
      .setFooter({ text: "Minecraft • Guide du Host", iconURL: interaction.client.user.displayAvatarURL() })
      .setTimestamp();

    await interaction.channel.send({ embeds: [embed] });
    await interaction.reply({ content: "✅ Message explicatif envoyé dans ce salon.", ephemeral: true });
  },
};
