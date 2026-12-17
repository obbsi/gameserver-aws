// purge-all-commands.js
const { REST, Routes } = require('discord.js');
require('dotenv').config();

const rest = new REST().setToken(process.env.DISCORD_TOKEN);

(async () => {
  try {
    console.log('🧹 Suppression des commandes slash GUILDE & GLOBALES...');

    // Suppression des commandes de guilde (serveur)
    const guildData = await rest.put(
      Routes.applicationGuildCommands(process.env.DISCORD_CLIENT_ID, process.env.DISCORD_GUILD_ID),
      { body: [] }
    );
    console.log(`✅ ${guildData.length} commandes de guilde supprimées.`);

    // Suppression des commandes globales
    const globalData = await rest.put(
      Routes.applicationCommands(process.env.DISCORD_CLIENT_ID),
      { body: [] }
    );
    console.log(`✅ ${globalData.length} commandes globales supprimées.`);

    console.log('🚀 Purge terminée.');
  } catch (error) {
    console.error('❌ Erreur lors de la purge :', error);
  }
})();