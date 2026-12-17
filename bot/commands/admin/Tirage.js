const { SlashCommandBuilder } = require('discord.js');
require('dotenv').config();

module.exports = {
  data: new SlashCommandBuilder()
    .setName('tirage-reaction')
    .setDescription('🎯 (Admin uniquement) Tire au sort parmi les réactions sur un message donné.'),

  async execute(interaction) {
    const isAdmin = interaction.member.roles.cache.has(process.env.DISCORD_ADMIN_ROLE_ID);
    const isOwner = interaction.user.id === process.env.DISCORD_SERVER_OWNER_ID;

    if (!isAdmin && !isOwner) {
      await interaction.reply({ content: "🚫 Cette commande est réservée aux administrateurs ou au propriétaire du serveur.", ephemeral: true });
      return;
    }

    const { DISCORD_DRAW_CHANNEL_ID, DISCORD_DRAW_MESSAGE_ID, DISCORD_DRAW_EMOJI } = process.env;
    if (!DISCORD_DRAW_CHANNEL_ID || !DISCORD_DRAW_MESSAGE_ID || !DISCORD_DRAW_EMOJI) {
      await interaction.reply({ content: 'Le tirage au sort doit être configuré.', ephemeral: true });
      return;
    }

    try {
      const channel = await interaction.client.channels.fetch(DISCORD_DRAW_CHANNEL_ID);
      const message = await channel.messages.fetch(DISCORD_DRAW_MESSAGE_ID);
      const reaction = message.reactions.cache.get(DISCORD_DRAW_EMOJI);

      if (!reaction) {
        await interaction.reply({ content: '❌ Aucune réaction trouvée avec cet emoji.', ephemeral: true });
        return;
      }

      const users = await reaction.users.fetch();
      const filteredUsers = users.filter(user => !user.bot);

      if (filteredUsers.size === 0) {
        await interaction.reply({ content: '❌ Aucun participant trouvé.', ephemeral: true });
        return;
      }

      const participantList = Array.from(filteredUsers.values());

      // Tirage aléatoire
      const shuffled = participantList.sort(() => 0.5 - Math.random());
      const winners = shuffled.slice(0, 5); // 5 gagnants, pas de remplaçant

      let resultMessage = `🎉 **Tirage au sort parmi ${participantList.length} participants :**\n\n`;
      winners.forEach((user, index) => {
        resultMessage += `🏆 Gagnant ${index + 1} : <@${user.id}>\n`;
      });

      await interaction.reply({ content: resultMessage });

    } catch (error) {
      console.error('Erreur pendant le tirage :', error);
      await interaction.reply({ content: '❌ Une erreur est survenue lors du tirage.', ephemeral: true });
    }
  },
};
