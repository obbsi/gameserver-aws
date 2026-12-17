const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { runECSTask } = require("../../services/createServer");
const { registerECSTask, getLocalDatabase, getActiveTaskForUser } = require("../../services/serverDatabase");
const { createChannel, sendMessage } = require("../../services/discord");
const { checkServerReadiness } = require("../../services/serverReadinessCheck");
const { v4: uuidv4 } = require('uuid');
const mysql = require('mysql2/promise');
require('dotenv').config();

const lastRequests = new Map();

module.exports = {
	data: new SlashCommandBuilder()
		.setName('create-host')
		.setDescription("🎮 Crée ton serveur Minecraft !")
		.addStringOption(option =>
			option.setName('type_serveur')
				.setDescription('🔐 Mode d\'authentification du serveur')
				.setRequired(true)
				.addChoices(
					{ name: '🌍 Non officiel (crack autorisé)', value: 'non_official' },
					{ name: '🛡️ Officiel', value: 'official' },
				)
		)
		.addStringOption(option =>
			option.setName('slots')
				.setDescription('👥 Nombre de joueurs prévus sur le serveur')
				.setRequired(true)
				.addChoices(
					{ name: '👶 Moins de 12 joueurs', value: 'under_12' },
					{ name: '👨‍👩‍👧‍👦 Plus de 12 joueurs', value: 'over_12' },
				)
		),

	async execute(interaction) {
		const userId = interaction.member.id;
		const isAdmin = interaction.member.roles.cache.has(process.env.DISCORD_ADMIN_ROLE_ID);
		const hasRole = interaction.member.roles.cache.some(role =>
			[process.env.DISCORD_USER_ROLE_ID, process.env.DISCORD_ADMIN_ROLE_ID].includes(role.id)
		);

		if (!hasRole) {
			return interaction.reply({ content: '⛔ Vous n\'avez pas la permission d\'utiliser cette commande.', ephemeral: true });
		}

		if (!isAdmin && getActiveTaskForUser(userId)) {
			return interaction.reply({ content: '🚫 Vous avez déjà un serveur actif.', ephemeral: true });
		}

		const now = Date.now();
		const last = lastRequests.get(userId);
		if (!isAdmin && last && now - last < 5 * 60 * 1000) {
			const minutesLeft = Math.ceil((5 * 60 * 1000 - (now - last)) / 60000);
			return interaction.reply({ content: `🕒 Attendez encore ${minutesLeft} minute(s) avant une nouvelle demande.`, ephemeral: true });
		}

		const type_server = interaction.options.getString('type_serveur');
		const slot_choice = interaction.options.getString('slots');
		const isMaxSlots = slot_choice === 'over_12';
		const ticketType = isMaxSlots ? 'ticket_max' : 'ticket_min';

		const db = await mysql.createConnection({
			host: process.env.DB_HOST,
			user: process.env.DB_USER,
			password: process.env.DB_PASS,
			database: process.env.DB_NAME,
		});

		const [rows] = await db.execute(
			`SELECT ${ticketType} FROM users WHERE discord_id = ?`,
			[userId]
		);

		if (!rows.length || rows[0][ticketType] <= 0) {
			return interaction.reply({
				content: `⛔ Vous n'avez pas de ${ticketType.replace('_', ' ')} disponible.`,
				ephemeral: true
			});
		}

		await interaction.reply({ content: "🚀 Lancement du serveur en cours...", ephemeral: true });

		const username = interaction.member.user.globalName ?? interaction.member.user.username;
		const channelId = await createChannel(userId, `📦・private-${username}`);
		await sendMessage(channelId, `👋 Bienvenue <@${userId}> ! Le serveur est en préparation...`);

		const token = uuidv4();
		const taskDetails = await runECSTask("minecraft-server", [
			...(process.env.GAMESERVER_TOKEN_FILE ? [
				{ name: "GAMESERVER_ADMIN_TOKEN", value: token },
				{ name: "GAMESERVER_TOKEN_FILE", value: process.env.GAMESERVER_TOKEN_FILE },
			] : []),
			{ name: "ALLOW_NON_OFFICIAL", value: (type_server === "non_official").toString() },
			{ name: "IS_MAX_SLOTS", value: isMaxSlots.toString() },
		]);

		await sendMessage(channelId, `📡 Déploiement du serveur en cours...`);

		await registerECSTask(taskDetails.taskArn, taskDetails.publicIpAddress, type_server, token, channelId, userId);

		await db.execute(
			`UPDATE users SET ${ticketType} = ${ticketType} - 1 WHERE discord_id = ? AND ${ticketType} > 0`,
			[userId]
		);

		const embed = new EmbedBuilder()
			.setTitle("🧱 Nouveau serveur lancé")
			.setDescription(`💡 Serveur **${type_server === 'official' ? 'officiel' : 'non officiel'}**, demandé par <@${userId}>\n👥 Slots : ${slot_choice === 'over_12' ? 'Plus de 12' : 'Moins de 12'}`)
			.setColor(type_server === 'official' ? 0x3498db : 0xf39c12)
			.setFooter({ text: `Token : ${token.substring(0, 8)}...`, iconURL: interaction.member.displayAvatarURL() })
			.setTimestamp();

		await sendMessage(process.env.DISCORD_LOG_CHANNEL_ID, { embeds: [embed] });

		await checkServerReadiness(interaction.client, taskDetails.publicIpAddress, channelId, taskDetails.taskArn);

		lastRequests.set(userId, now);
	},
};
