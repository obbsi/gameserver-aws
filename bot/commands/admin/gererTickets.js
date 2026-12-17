const { SlashCommandBuilder } = require('discord.js');
const mysql = require('mysql2/promise');
require('dotenv').config();

module.exports = {
  data: new SlashCommandBuilder()
    .setName('tickets')
    .setDescription('🎟️ Gérer les tickets d\'un membre')
    .addSubcommand(sub =>
      sub.setName('consulter')
        .setDescription('📊 Voir les tickets d\'un membre.')
        .addUserOption(opt =>
          opt.setName('membre')
            .setDescription('Utilisateur')
            .setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('ajouter')
        .setDescription('➕ Ajouter des tickets à un membre.')
        .addUserOption(opt =>
          opt.setName('membre')
            .setDescription('Utilisateur')
            .setRequired(true))
        .addIntegerOption(opt =>
          opt.setName('quantite')
            .setDescription('Nombre de tickets à ajouter')
            .setRequired(true))
        .addStringOption(opt =>
          opt.setName('type')
            .setDescription('Type de ticket')
            .addChoices(
              { name: '🎟️ Ticket Mini', value: 'ticket_min' },
              { name: '🎟️ Ticket Max', value: 'ticket_max' }
            )
            .setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('retirer')
        .setDescription('➖ Retirer des tickets à un membre.')
        .addUserOption(opt =>
          opt.setName('membre')
            .setDescription('Utilisateur')
            .setRequired(true))
        .addIntegerOption(opt =>
          opt.setName('quantite')
            .setDescription('Nombre de tickets à retirer')
            .setRequired(true))
        .addStringOption(opt =>
          opt.setName('type')
            .setDescription('Type de ticket')
            .addChoices(
              { name: '🎟️ Ticket Mini', value: 'ticket_min' },
              { name: '🎟️ Ticket Max', value: 'ticket_max' }
            )
            .setRequired(true))
    ),

  async execute(interaction) {
    const isAdmin = interaction.member.roles.cache.some(role => role.id === process.env.DISCORD_ADMIN_ROLE_ID);
    if (!isAdmin) {
      return interaction.reply({ content: "⛔ Vous n'avez pas la permission d'utiliser cette commande.", ephemeral: true });
    }

    const sub = interaction.options.getSubcommand();
    const member = interaction.options.getUser('membre');

    const connection = await mysql.createConnection({
      host: process.env.DB_HOST,
      user: process.env.DB_USER,
      password: process.env.DB_PASS,
      database: process.env.DB_NAME
    });

    const [existing] = await connection.execute("SELECT * FROM users WHERE discord_id = ?", [member.id]);
    const userExists = existing.length > 0;

    if (sub === 'consulter') {
      if (!userExists) {
        return interaction.reply({ content: `❌ Aucun ticket trouvé pour <@${member.id}>.`, ephemeral: true });
      }
      const { ticket_min, ticket_max } = existing[0];
      return interaction.reply({
        content: `🎫 **Tickets de ${member.username}** :\n- Mini : \`${ticket_min}\`\n- Max : \`${ticket_max}\``,
        ephemeral: true
      });
    }

    const quantite = interaction.options.getInteger('quantite');
    const type = interaction.options.getString('type');

    if (sub === 'ajouter') {
      if (!userExists) {
        await connection.execute("INSERT INTO users (discord_id, ticket_min, ticket_max) VALUES (?, 0, 0)", [member.id]);
      }
      await connection.execute(`UPDATE users SET ${type} = ${type} + ? WHERE discord_id = ?`, [quantite, member.id]);
      const [updated] = await connection.execute("SELECT * FROM users WHERE discord_id = ?", [member.id]);
      return interaction.reply({
        content: `✅ Ajout de \`${quantite}\` ${type} à <@${member.id}>.\nTotal : \`${updated[0][type]}\``,
        ephemeral: true
      });
    }

    if (sub === 'retirer') {
      if (!userExists) {
        return interaction.reply({ content: `❌ <@${member.id}> n'a pas de tickets.`, ephemeral: true });
      }

      if (existing[0][type] < quantite) {
        return interaction.reply({
          content: `❌ Impossible de retirer \`${quantite}\`, il n'y a que \`${existing[0][type]}\` tickets.`,
          ephemeral: true
        });
      }

      await connection.execute(`UPDATE users SET ${type} = ${type} - ? WHERE discord_id = ?`, [quantite, member.id]);
      const [updated] = await connection.execute("SELECT * FROM users WHERE discord_id = ?", [member.id]);
      return interaction.reply({
        content: `🗑️ Retrait de \`${quantite}\` ${type} à <@${member.id}>.\nReste : \`${updated[0][type]}\``,
        ephemeral: true
      });
    }
  }
};
