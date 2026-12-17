const { SlashCommandBuilder } = require('discord.js');
const { getLocalDatabase, getECSTasks } = require('../../services/serverDatabase');
const { getUser } = require('../../services/discord');
const { killServer } = require('../../services/killServer');
const { getClusterARN } = require('../../services/ecs');
require('dotenv').config();

async function getAdminAutocomplete() {
    const localDatabase = getLocalDatabase();
    const choices = [];

    for (const taskId in localDatabase) {
        const task = localDatabase[taskId];
        const member = await getUser(task.userId);
        const displayName = member?.user?.globalName ?? member?.user?.username ?? "Utilisateur inconnu";
        choices.push({ name: `Serveur de ${displayName}`, value: taskId });
    }

    return choices;
}

function getUserAutocomplete(userId) {
    const localDatabase = getLocalDatabase();
    return Object.entries(localDatabase)
        .filter(([_, task]) => task.userId === userId)
        .map(([taskId]) => ({ name: "Mon serveur", value: taskId }));
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('delete-host')
        .setDescription("Permet de stopper le serveur Minecraft à la demande.")
        .addStringOption(option =>
            option.setName('serveur')
                .setDescription('Quel serveur est à stopper ?')
                .setRequired(true)
                .setAutocomplete(true)
        ),

    async autocomplete(interaction) {
        await getECSTasks(); // Reload local database

        const member = interaction.member;
        const isAdmin = member.roles.cache.has(process.env.DISCORD_ADMIN_ROLE_ID);

        let choices = isAdmin
            ? await getAdminAutocomplete()
            : getUserAutocomplete(member.id);

        if (choices.length === 0) {
            choices.push({ name: "Il n'y a aucun serveur à arrêter", value: "none" });
        }

        await interaction.respond(
            choices.map(choice => ({
                name: choice.name,
                value: choice.value.split('/').pop() // extrait juste l'ID
            }))
        );
    },

    async execute(interaction) {
        const localDatabase = getLocalDatabase();
        const member = interaction.member;
        const userId = member.id;
        const serverId = interaction.options.getString('serveur');

        if (serverId === 'none') {
            return interaction.reply({ content: "Il n'y a aucun serveur à arrêter.", ephemeral: true });
        }

        const clusterArn = await getClusterARN(process.env.AWS_ECS_CLUSTER_NAME);
        const taskArn = `${clusterArn.replace(':cluster/', ':task/')}/${serverId}`;

        const task = localDatabase[taskArn];

        if (!task) {
            return interaction.reply({ content: "Le serveur n'existe pas.", ephemeral: true });
        }

        const isOwner = task.userId === userId;
        const isAdmin = member.roles.cache.has(process.env.DISCORD_ADMIN_ROLE_ID);

        if (!isOwner && !isAdmin) {
            return interaction.reply({ content: "🚫 Vous n'avez pas la permission d'arrêter ce serveur.", ephemeral: true });
        }

        await killServer(taskArn);
        await interaction.reply({ content: "⛔ Le serveur a bien été stoppé.", ephemeral: true });
    },
};
