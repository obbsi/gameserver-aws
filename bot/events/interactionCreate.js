const { Events, EmbedBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { killServer } = require('../services/killServer');
const { getLocalDatabase } = require('../services/serverDatabase');

module.exports = {
	name: Events.InteractionCreate,
	async execute(interaction) {
		// 🎯 Slash command
		if (interaction.isChatInputCommand()) {
			const command = interaction.client.commands.get(interaction.commandName);

			if (!command) {
				console.error(`No command matching ${interaction.commandName} was found.`);
				return;
			}

			try {
				await command.execute(interaction);
			} catch (error) {
				console.error(error);
				if (interaction.replied || interaction.deferred) {
					await interaction.followUp({ content: '❌ Une erreur est survenue pendant l\'exécution de la commande.', ephemeral: true });
				} else {
					await interaction.reply({ content: '❌ Une erreur est survenue pendant l\'exécution de la commande.', ephemeral: true });
				}
			}
		}

		// 🛑 Bouton d'arrêt de serveur
		if (interaction.isButton() && interaction.customId.startsWith('stop_server_')) {
			const token = interaction.customId.replace('stop_server_', '');
			const task = Object.values(getLocalDatabase()).find(task => task.token === token);

			if (!task) {
				await interaction.reply({ content: "⚠️ Ce serveur a déjà été arrêté ou n'existe plus.", ephemeral: true });
				return;
			}

			const isOwner = interaction.user.id === task.userId;
			const isAdmin = interaction.member.roles.cache.has(process.env.DISCORD_ADMIN_ROLE_ID);

			if (!isOwner && !isAdmin) {
				await interaction.reply({ content: "🚫 Vous n'avez pas la permission d'arrêter ce serveur.", ephemeral: true });
				return;
			}

			await interaction.reply({ content: "⏳ Arrêt du serveur en cours...", ephemeral: true });
			await killServer(task.taskId, interaction.client); // Passe le client ici

			// Suppression du message d'annonce déplacée dans killServer.js, donc plus besoin ici
		}

		// 📣 Bouton d'annonce - ouverture du modal
		if (interaction.isButton() && interaction.customId.startsWith('announce_server_')) {
			const token = interaction.customId.replace('announce_server_', '');
			const task = Object.values(getLocalDatabase()).find(task => task.token === token);

			if (!task) {
				await interaction.reply({ content: "❌ Impossible de retrouver les détails du serveur.", ephemeral: true });
				return;
			}
			if (task.hasAnnounced) {
        		await interaction.reply({ content: "🚫 Ce serveur a déjà été annoncé.", ephemeral: true });
        		return;
    		}

			task.hasAnnounced = true;
			
			const modal = new ModalBuilder()
				.setCustomId(`submit_announcement_${token}`)
				.setTitle('📣 Annoncer votre serveur');

			modal.addComponents(
				new ActionRowBuilder().addComponents(
					new TextInputBuilder()
						.setCustomId('slots')
						.setLabel('Nombre de slots à combler')
						.setPlaceholder('ex: 12')
						.setStyle(TextInputStyle.Short)
						.setRequired(true)
				),
				new ActionRowBuilder().addComponents(
					new TextInputBuilder()
						.setCustomId('classes')
						.setLabel('Mode de jeu')
						.setPlaceholder('oui/non')
						.setStyle(TextInputStyle.Short)
						.setRequired(false)
				),
				new ActionRowBuilder().addComponents(
					new TextInputBuilder()
						.setCustomId('niveau')
						.setLabel('Niveau de jeu')
						.setStyle(TextInputStyle.Short)
						.setRequired(false)
				),
				new ActionRowBuilder().addComponents(
					new TextInputBuilder()
						.setCustomId('autres')
						.setLabel('Autres détails ?')
						.setStyle(TextInputStyle.Paragraph)
						.setRequired(false)
				)
			);

			await interaction.showModal(modal);
		}

		// 📝 Submit du formulaire d'annonce
		if (interaction.isModalSubmit() && interaction.customId.startsWith('submit_announcement_')) {
			const token = interaction.customId.replace('submit_announcement_', '');
			const task = Object.values(getLocalDatabase()).find(task => task.token === token);

			if (!task) {
				await interaction.reply({ content: "❌ Impossible de retrouver les détails du serveur.", ephemeral: true });
				return;
			}

			const slots = interaction.fields.getTextInputValue('slots');
			const classes = interaction.fields.getTextInputValue('classes');
			const niveau = interaction.fields.getTextInputValue('niveau');
			const autres = interaction.fields.getTextInputValue('autres');

			task.slots = slots;

			// Organisation des détails dans des champs séparés et espacés
			const detailsFields = [];
			if (classes) {
				detailsFields.push({ name: '🎲 Mode de jeu', value: classes, inline: true });
			}
			if (niveau) {
				detailsFields.push({ name: '📊 Niveau', value: niveau, inline: true });
			}
			if (autres) {
				detailsFields.push({ name: '📝 Autres détails', value: autres, inline: false });
			}

			const embed = new EmbedBuilder()
				.setTitle('🎮 Nouveau serveur Minecraft lancé !')
				.setDescription(
					`> <@${task.userId}> vient d'ouvrir un serveur. Rejoignez-le dès maintenant !\n\n📋 **Détails du host**`
				)
				.addFields(
					{ name: '\u200B', value: `• \`${task.slots || '???'} joueurs\``, inline: true },
					{ name: '\u200B', value: `• ${task.typeServer === 'official' ? 'Premium uniquement' : 'Crack accepté'}`, inline: true },
					{ name: '\u200B', value: `• \`${task.publicIpAddress || 'Non disponible'}\``, inline: false },
					// Ajoute un champ vide pour l'espacement si des détails sont présents
					...(detailsFields.length > 0 ? [{ name: '\u200B', value: '\u200B', inline: false }] : []),
					...detailsFields
				)
				.setFooter({ text: 'Minecraft - Instance à la demande', iconURL: interaction.client.user.displayAvatarURL() })
				.setColor(0x5A32F2)
				.setTimestamp();

			const announceChannel = await interaction.client.channels.fetch(process.env.DISCORD_ANNOUNCEMENT_CHANNEL_ID);
			if (!announceChannel) {
				await interaction.reply({ content: '❌ Impossible de trouver le salon d’annonce.', ephemeral: true });
				return;
			}

			const sent = await announceChannel.send({
				content: process.env.DISCORD_ANNOUNCEMENT_ROLE_ID
					? `<@&${process.env.DISCORD_ANNOUNCEMENT_ROLE_ID}> 📢 Un nouveau serveur est disponible !`
					: '📢 Un nouveau serveur est disponible !',
				embeds: [embed],
			});

			task.announceMessageId = sent.id;

			await interaction.reply({ content: '✅ Votre serveur a bien été annoncé dans le salon public !', ephemeral: true });

			// Désactive le bouton "Annoncer mon serveur" sur le message d'origine
			if (task.readyMessageId && task.channelId) {
				try {
					const readyChannel = await interaction.client.channels.fetch(task.channelId);
					const readyMsg = await readyChannel.messages.fetch(task.readyMessageId);
					const row = readyMsg.components[0];
					if (row) {
						const newRow = ActionRowBuilder.from(row);
						newRow.components = newRow.components.map(btn =>
							btn.customId === `announce_server_${task.token}`
								? ButtonBuilder.from(btn).setDisabled(true)
								: btn
						);
						await readyMsg.edit({ components: [newRow] });
					}
				} catch (e) {
					console.warn("Impossible de désactiver le bouton d'annonce :", e.message);
				}
			}
		}
	},
};