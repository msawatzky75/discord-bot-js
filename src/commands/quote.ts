import debug from "debug";
import {
	ChatInputCommandInteraction,
	Collection,
	Message,
	SlashCommandBuilder,
	Snowflake,
	TextChannel,
} from "discord.js";
import type { Command } from "./index";
import Fuse from "fuse.js";
import type { IFuseOptions } from "fuse.js";
import util from "../util.js";
import { getMessages } from "../helpers/messages.js";

const d = debug("bot.commands.quote");

const fuseOptions: IFuseOptions<Message<true>> = {
	keys: [{ name: "content", weight: 1 }],
	includeScore: true,
	threshold: 0.5,
	ignoreLocation: true,
	findAllMatches: true,
};

const command: Command = {
	data: new SlashCommandBuilder()
		.setName("quote")
		.addStringOption((b) => b.setName("search").setRequired(false).setDescription("Fuzzy search all quotes"))
		.setDescription("Sends a random quote from the quote wall."),

	async execute(interaction: ChatInputCommandInteraction): Promise<void> {
		if (!interaction.deferred) await interaction.deferReply();
		// get a random message from the quote channel and send it to the channel the command was sent in
		const quoteChannel = interaction.guild?.channels.cache.find((c) => {
			if (!(c instanceof TextChannel)) return false;
			return c.topic?.includes("#quotes");
		});

		if (!(quoteChannel instanceof TextChannel)) throw new Error("Could not find quote channel");

		const searchTerm = interaction.options.getString("search");
		const serverMessages = await getMessages(quoteChannel);
		let selectedMessage: Message | null = null;

		if (!serverMessages) {
			d("No messages in quotes channel");
			await util.sendReply(interaction, "No messages in quotes channel.");
			return;
		}

		if (searchTerm) {
			selectedMessage = searchQuotes(searchTerm, serverMessages);
			if (!selectedMessage) {
				d("Failed to find match for quote search");
				await util.sendReply(interaction, "Failed to find a match for '" + searchTerm + "'.");
				return;
			}
		}

		// if no selected message, pick a random one
		if (!selectedMessage) {
			selectedMessage = serverMessages.random() ?? null;
		}

		if (!selectedMessage) {
			await util.sendReply(interaction, "Could not find a quote.");
			return;
		}

		// replace mentions with their names
		const content = formatQuote(selectedMessage);

		util.sendReply(interaction, content);
	},
};

function searchQuotes(search: string, messages: Collection<string, Message<true>>): Message<true> | null {
	const fuse = new Fuse(
		messages.map((m) => m),
		fuseOptions,
	);
	const results = fuse.search(search, { limit: 15, });
	if (results.length) {
		d(`results of search for '${search}':`);
		d(results.entries().map(x => `${x[1].score}: ${x[1].item.content}`).toArray().join("\n"));
		return (new Collection(results.entries()).random()?.item) ?? null;
	}

	return null;
}

function formatQuote(message: Message) {
	return message.content.replace(/<@!?(\d+)>/g, (match) => {
		const id = match.replace(/<@!?/, "").replace(/>/, "");
		const member = message.mentions.users.get(id);
		return `**${member?.username.trim()}**`;
	});
}

export default command;
