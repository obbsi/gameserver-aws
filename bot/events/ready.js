const { Events, ActivityType } = require('discord.js');
const { getECSTasks } = require('../services/serverDatabase');
const { init, leaveUnwantedGuilds } = require('../services/discord');
const { watchServerRunTime } = require('../watcher/serversRunTime');
const { watchServersMinPlayers } = require('../watcher/serversMinPlayers');
const { watchStoppedServers } = require('../watcher/watchStoppedServers');

module.exports = {
	name: Events.ClientReady,
	once: true,
	async execute(client) {
		// Initialisation du bot sur les guilds autorisées
		await init(client.guilds);
		await leaveUnwantedGuilds(client);

		console.log(`✅ Bot prêt ! Connecté en tant que ${client.user.tag}`);

		// Affichage d'une activité personnalisée pour le bot
		client.user.setPresence({
			activities: [{
				name: '/create-host • v2.0',
				type: ActivityType.Playing
			}],
			status: 'online'
		});

		// Préchargement des tâches actives (depuis DynamoDB)
		await getECSTasks();

		// Démarrage des watchers (surveillance des serveurs)
		watchServerRunTime();         // ⏱️ Durée max autorisée
		watchServersMinPlayers();     // 👥 Joueurs minimums
		watchStoppedServers();        // 🛑 Détection des arrêts manuels
	},
};
