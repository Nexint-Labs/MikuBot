const { SlashCommandBuilder, ButtonBuilder, ButtonStyle, ActionRowBuilder } = require('discord.js');
const { optOutIntChk } = require('../../functions/optOutIntChk.js');
const { workCheck } = require('../../functions/currency.js');
const { embed, embedPlusDesc } = require('../../functions/embed.js');
const { dmNotify } = require('../../functions/notify.js');
const { addCommandsUsed } = require('../../functions/usageData.js');
const { abbrevBalance } = require('../../functions/abbrevValues.js');
const { jobs, choiceCount } = require('./config.js')
const { devMode, devMsg } = require('../../config.js');

module.exports = {
    cooldown: 30,
    data: new SlashCommandBuilder()
        .setName('apply')
        .setDescription('Apply for a job!'),
    async execute(interaction) {
        const response = await interaction.deferReply({
            withResponse: true,
        });

        const { isBlacklisted } = require('../../functions/blacklist.js');
        const { server } = require('../../config.js');
        if (await isBlacklisted(interaction.user.id, server)) {
            let msg = await embed("Warning", "You have been blacklisted from all Nexint services.", null, null);
            await interaction.editReply({
                embeds: [msg]
            });
            return;
        }
        let guildMember = interaction.user;
        let value = await optOutIntChk(guildMember);
        if (value == -1) {
            let userEmbed = await embed("Apply", "You are opted out. Balance commands will not work.", null, null);
            await interaction.editReply({
                embeds: [userEmbed]
            });
            return;
        }

        // shortened?
        let shortened = true;
        let chance = 0;
        let chances = [];
        let choices = [];

        // Refresh Jobs Function
        const refreshJobs = async function (refresh) {
            chance = 0;
            chances = [];
            for (let i = 0; i < jobs.length; i++) {
                chance += jobs[i].chance
                chances.push(jobs[i].chance);
            }
            if (refresh) {
                // Pull 3 random jobs.
                choices = [];
                for (let i = 0; i < choiceCount; i++) {
                    let rng = Math.floor(Math.random() * chance);
                    let choice = 0;
                    let tmp = 0;
                    while (tmp <= rng) {
                        tmp += jobs[choice].chance;
                        choice += 1;
                    }
                    choices.push([choice - 1, Math.floor(jobs[choice - 1].wage * ((Math.random() * 0.4) + 0.8))]);
                }
            }

            // Build jobs
            let msg = "";
            let titleDescArray = [];
            for (let i = 0; i < choiceCount; i++) {
                msg = "";
                titleDescArray.push(`\n\nJob ${i + 1}: ${jobs[choices[i][0]].name}`);
                if (shortened) {
                    msg += `\nWage: ${(await abbrevBalance(choices[i][1])).displayValue}`;
                    msg += `\nDays before fired: ${(await abbrevBalance(jobs[choices[i][0]].maxDays)).displayValue}`;
                    msg += `\n-# Odds: ${Math.round((jobs[choices[i][0]].chance / chance) * 10000) / 100}%`
                } else {
                    msg += `\nWage: ${(await abbrevBalance(choices[i][1])).value}`;
                    msg += `\nDays before fired: ${jobs[choices[i][0]].maxDays}`;
                    msg += `\n-# Odds: ${Math.round((jobs[choices[i][0]].chance / chance) * 10000) / 100}%`
                }
                if (choices[i][1] < 0) {
                    msg += "\n-# This job has a negative salary."
                }
                titleDescArray.push(msg);
            }
            msg = "Apply for a job!"
            if (devMode) {
                msg += "\n-# " + devMsg;
            }
            let embedBuild = await embedPlusDesc("Apply", msg, null, null, titleDescArray[0], titleDescArray[1], titleDescArray[2], titleDescArray[3], titleDescArray[4], titleDescArray[5]);
            return embedBuild;
        }
        let userEmbed = await refreshJobs(true);

        // Action row for jobs
        const rowBuild = async function () {
            const row = new ActionRowBuilder();
            row.addComponents(
                new ButtonBuilder()
                    .setCustomId("refresh")
                    .setLabel('🔄')
                    .setStyle(ButtonStyle.Secondary)
            );
            for (let i = 0; i < choiceCount; i++) {
                row.addComponents(
                    new ButtonBuilder()
                        .setCustomId(i.toString())
                        .setLabel('Job ' + (i + 1))
                        .setStyle(ButtonStyle.Primary)
                );
            }
            if (shortened) {
                row.addComponents(
                    new ButtonBuilder()
                        .setCustomId("short")
                        .setLabel('Short? ✔')
                        .setStyle(ButtonStyle.Success)
                );
            } else {
                row.addComponents(
                    new ButtonBuilder()
                        .setCustomId("short")
                        .setLabel('Short? ❌')
                        .setStyle(ButtonStyle.Danger)
                );
            }
            return row;
        }

        // Second row for confirm / back
        const rowBuild2 = async function (cont) {
            let row = new ActionRowBuilder();
            row.addComponents(
                new ButtonBuilder()
                    .setCustomId("back2")
                    .setLabel('Back')
                    .setStyle(ButtonStyle.Danger)
            );
            if (cont) {
                row.addComponents(
                    new ButtonBuilder()
                        .setCustomId("cont")
                        .setLabel('Continue')
                        .setStyle(ButtonStyle.Success)
                );
            }
            return row;
        }
        let row = await rowBuild();

        // Send the reply
        await interaction.editReply({
            embeds: [userEmbed],
            components: [row],
            withResponse: true,
            withReply: true
        });

        // Apply function

        const apply = async function (jobID) {
            // Check for button input
            const collectorFilter = i => i.user.id === interaction.user.id;
            try {
                const confirmation = await response.resource.message.awaitMessageComponent({ filter: collectorFilter, time: 120_000 });

                // Toggle short
                if (confirmation.customId == "short") {
                    shortened = !shortened;
                    row = await rowBuild();
                    userEmbed = await refreshJobs(false);
                    await confirmation.update({
                        embeds: [userEmbed],
                        components: [row],
                        withResponse: true,
                        withReply: true
                    })
                    await apply();
                    return;
                }

                // Refresh
                if (confirmation.customId == "refresh") {
                    row = await rowBuild();
                    userEmbed = await refreshJobs(true);
                    await confirmation.update({
                        embeds: [userEmbed],
                        components: [row],
                        withResponse: true,
                        withReply: true
                    })
                    await apply();
                    return;
                }

                if (jobID === undefined) {
                    let row2 = await rowBuild2(true);
                    if (shortened) {
                        userEmbed = await embedPlusDesc("Apply", `Do you wish to apply for Job ${Number(confirmation.customId) + 1} (${jobs[choices[confirmation.customId][0]].name})?`, null, null, "Job Stats:", `Wage: ${(await abbrevBalance(choices[confirmation.customId][1])).displayValue}\nDays Till Fired: ${jobs[choices[confirmation.customId][0]].maxDays}`);
                    } else {
                        userEmbed = await embedPlusDesc("Apply", `Do you wish to apply for Job ${Number(confirmation.customId) + 1} (${jobs[choices[confirmation.customId][0]].name})?`, null, null, "Job Stats:", `Wage: ${(await abbrevBalance(choices[confirmation.customId][1])).value}\nDays Till Fired: ${jobs[choices[confirmation.customId][0]].maxDays}`);
                    }
                    await confirmation.update({
                        embeds: [userEmbed],
                        components: [row2],
                        withResponse: true,
                        withReply: true
                    })
                    await apply(Number(confirmation.customId));
                    return;
                }

                // Refresh
                if (confirmation.customId == "back2") {
                    row = await rowBuild();
                    userEmbed = await refreshJobs(false);
                    await confirmation.update({
                        embeds: [userEmbed],
                        components: [row],
                        withResponse: true,
                        withReply: true
                    })
                    await apply();
                    return;
                }

                // Succeed applying
                let workUser = await workCheck(guildMember);
                let appliedJob = jobID;
                workUser.wage = choices[appliedJob][1];
                workUser.lastWorked = Math.floor(Date.now() / 1000);
                workUser.jobId = choices[appliedJob][0];
                workUser.workCount = 0;
                await workUser.save()

                // analytics
                addCommandsUsed(interaction.user);

                // Send message
                userEmbed = await embed("Apply", `You are now a(n) ${jobs[choices[appliedJob][0]].name}. Your starting salary is ${choices[appliedJob][1]} coins.`, null, null);
                await confirmation.update({
                    embeds: [userEmbed],
                    components: [],
                })

                // DM Notify
                let result = await dmNotify(guildMember, `You are now a(n) ${jobs[choices[appliedJob][0]].name}.\nYour starting salary is ${choices[appliedJob][1]} coins.\nYou applied here: ${response.resource.message.url}!`, null, null);
                if (result !== 0 && result.rawError.message != "Cannot send messages to this user") {
                    throw result;
                }
                return;
            } catch (error) {

                // Interaction Collector Errors
                if (error.name.toLowerCase().includes("[InteractionCollectorError]".toLowerCase())) {
                    if (response.resource.message.components[0] !== undefined) {
                        // Map over the components in the action row and disable each one
                        const disabledComponents = response.resource.message.components[0].components.map(component => {
                            // Use the ButtonBuilder.from() method to create a mutable button object from the existing data
                            return ButtonBuilder.from(component.data).setDisabled(true);
                        });

                        // Create a new ActionRowBuilder with the now-disabled buttons
                        const updatedRow = new ActionRowBuilder().addComponents(disabledComponents);

                        try {
                            await interaction.editReply({
                                components: [updatedRow]
                            });
                        } catch { }
                    }
                } else if (error.name != "Unknown interaction") {
                    console.log(error.name);
                    throw error;
                }
            }
        }
        await apply();
    },
};