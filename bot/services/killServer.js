const aws_library = require("aws-sdk");
const { deleteEcsTask, getTaskDetails, getECSTasks } = require("./serverDatabase");
const { deleteChannel, sendMessage } = require("./discord");
const { EmbedBuilder } = require("discord.js");
const { deleteSubdomain } = require("./dnsManager"); // ✅ nouveau module centralisé
require('dotenv').config();

const ecsClient = new aws_library.ECS({
    region: process.env.AWS_REGION,
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY_ID,
    }
});

const killECSTask = async (taskArn) => {
    const params = {
        cluster: process.env.AWS_ECS_CLUSTER_NAME,
        task: taskArn
    };
    return await ecsClient.stopTask(params).promise();
};

const killServer = async (taskArn, client) => {
    await getECSTasks(); // ⚠️ Important pour peupler localDatabase
    const details = await getTaskDetails(taskArn);

    await killECSTask(taskArn);
    await deleteEcsTask(taskArn);

    // Suppression du sous-domaine via dnsManager
    await deleteSubdomain(details.userId, details.token); // ✅ plus besoin de `username`
	// Suppression du message d'annonce si disponible
    if (details.announceMessageId && process.env.DISCORD_ANNOUNCEMENT_CHANNEL_ID) {
        console.log(`[killServer] announceMessageId: ${details.announceMessageId}`);
        try {
            const announceChannel = await client.channels.fetch(process.env.DISCORD_ANNOUNCEMENT_CHANNEL_ID);
            const message = await announceChannel.messages.fetch(details.announceMessageId);
            await message.delete();
        } catch (error) {
            console.warn(`Impossible de supprimer le message d'annonce : ${error.message}`);
        }
    }
    await sendMessage(details.channelId, "⛔ Le serveur a été stoppé. Ce salon sera supprimé dans 10 secondes.");

    const uptimeMinutes = Math.round((Date.now() - details.creationDate) / 60000);
    const uptimeHours = uptimeMinutes / 60;

    // Estimation du coût
    const vcpuPricePerHour = 0.0486;
    const memoryPricePerGbHour = 0.0053;
    const vcpuCount = 4;
    const memoryGb = 8;

    const estimatedCost = (vcpuCount * vcpuPricePerHour + memoryGb * memoryPricePerGbHour) * uptimeHours;

    const embed = new EmbedBuilder()
        .setTitle("📴 Serveur arrêté")
        .setDescription(`🧱 Le serveur de <@${details.userId}> a été stoppé après **${uptimeMinutes} minute(s)** d'activité.`)
        .addFields(
            { name: "⏳ Temps d'activité", value: `${uptimeMinutes} minutes`, inline: true },
            { name: "💵 Coût estimé", value: `${estimatedCost.toFixed(4)} USD`, inline: true }
        )
        .setColor(0xe74c3c)
        .setFooter({ text: `Minecraft • ECS Monitor` })
        .setTimestamp();

    await sendMessage(process.env.DISCORD_LOG_CHANNEL_ID, { embeds: [embed] });

    setTimeout(async () => {
        await deleteChannel(details.channelId);
    }, 10000);
};

module.exports = { killServer };
