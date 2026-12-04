
require("dotenv").config();

const {
  Client,
  GatewayIntentBits,
  ChannelType,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  SlashCommandBuilder,
  REST,
  Routes,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle
} = require("discord.js");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildPresences
  ]
});

let sistemaLigado = true;

const MEU_ID = "1569741220467572927";

const comandos = [
  new SlashCommandBuilder()
    .setName("painel")
    .setDescription("Publica o painel de Middleman"),

  new SlashCommandBuilder()
    .setName("ligar")
    .setDescription("Ativa novos atendimentos"),

  new SlashCommandBuilder()
    .setName("desligar")
    .setDescription("Pausa novos atendimentos")
];

const rest = new REST({ version: "10" }).setToken(process.env.TOKEN);

client.once("ready", async () => {
  console.log(`Bot conectado: ${client.user.tag}`);

  try {
    await rest.put(
      Routes.applicationGuildCommands(
        process.env.CLIENT_ID,
        process.env.GUILD_ID
      ),
      { body: comandos.map(c => c.toJSON()) }
    );
    console.log("Comandos registrados!");
  } catch (error) {
    console.error(error);
  }
});

function equipe(interaction) {
  return interaction.member.roles.cache.has(
    process.env.MIDDLEMAN_ROLE_ID
  );
}
client.on("presenceUpdate", (oldPresence, newPresence) => {
  if (newPresence.userId !== MEU_ID) return;

  const status = newPresence.status;

  if (status === "offline") {
    sistemaLigado = false;
    console.log("Dono offline: atendimentos pausados.");
  } else {
    sistemaLigado = true;
    console.log("Dono online: atendimentos liberados.");
  }
});
client.on("interactionCreate", async interaction => {
  if (interaction.isChatInputCommand()) {
    if (interaction.commandName === "ligar") {
      if (!equipe(interaction))
        return interaction.reply({
          content: "Você não tem autorização.",
          ephemeral: true
        });

      sistemaLigado = true;
      return interaction.reply("✅ Novos atendimentos ativados!");
    }

    if (interaction.commandName === "desligar") {
      if (!equipe(interaction))
        return interaction.reply({
          content: "Você não tem autorização.",
          ephemeral: true
        });

      sistemaLigado = false;
      return interaction.reply("⏸️ Novos atendimentos pausados!");
    }

    if (interaction.commandName === "painel") {
      if (!equipe(interaction))
        return interaction.reply({
          content: "Somente a equipe pode publicar o painel.",
          ephemeral: true
        });

      const embed = new EmbedBuilder()
        .setColor("#5865F2")
        .setTitle("🛡️ RLz_store | Middleman")
        .setDescription(
          "Precisa de ajuda para realizar uma troca?\n\n" +
          "Clique no botão abaixo para abrir um atendimento privado."
        )
        .setFooter({ text: "RLz_store • Sistema de negociações" });

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("abrir_ticket")
          .setLabel("Abrir Middleman")
          .setEmoji("🎫")
          .setStyle(ButtonStyle.Primary)
      );

      return interaction.reply({
        embeds: [embed],
        components: [row]
      });
    }
  }

  if (interaction.isButton() &&
      interaction.customId === "abrir_ticket") {

    if (!sistemaLigado)
      return interaction.reply({
        content: "⏸️ Os atendimentos estão pausados.",
        ephemeral: true
      });

    const modal = new ModalBuilder()
      .setCustomId("dados_troca")
      .setTitle("Solicitar Middleman");

    const outro = new TextInputBuilder()
      .setCustomId("outro")
      .setLabel("ID do outro participante")
      .setStyle(TextInputStyle.Short)
      .setRequired(true);

    const item = new TextInputBuilder()
      .setCustomId("item")
      .setLabel("O que será negociado?")
      .setStyle(TextInputStyle.Paragraph)
      .setRequired(true);

    const valor = new TextInputBuilder()
      .setCustomId("valor")
      .setLabel("Valor combinado (se houver)")
      .setStyle(TextInputStyle.Short)
      .setRequired(false);

    modal.addComponents(
      new ActionRowBuilder().addComponents(outro),
      new ActionRowBuilder().addComponents(item),
      new ActionRowBuilder().addComponents(valor)
    );

    return interaction.showModal(modal);
  }

  if (interaction.isModalSubmit() &&
      interaction.customId === "dados_troca") {

    await interaction.deferReply({ ephemeral: true });

    const guild = interaction.guild;
    const outroId = interaction.fields.getTextInputValue("outro").replace(/[<@!>]/g, "");
    const outro = await guild.members.fetch(outroId).catch(() => null);

    if (!outro)
      return interaction.editReply("Não encontrei o outro participante. Confira o ID.");

    if (outro.id === interaction.user.id)
      return interaction.editReply("Você precisa informar outra pessoa.");

    const item = interaction.fields.getTextInputValue("item");
    const valor = interaction.fields.getTextInputValue("valor") || "Não informado";

    const canal = await guild.channels.create({
      name: `troca-${interaction.user.username}`.toLowerCase().slice(0, 90),
      type: ChannelType.GuildText,
      permissionOverwrites: [
        {
          id: guild.roles.everyone.id,
          deny: [PermissionFlagsBits.ViewChannel]
        },
        {
          id: interaction.user.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory
          ]
        },
        {
          id: outro.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory
          ]
        },
        {
          id: process.env.MIDDLEMAN_ROLE_ID,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory
          ]
        }
      ]
    });

    const embed = new EmbedBuilder()
      .setColor("#5865F2")
      .setTitle("🤝 Nova negociação")
      .addFields(
        { name: "Participante 1", value: `<@${interaction.user.id}>` },
        { name: "Participante 2", value: `<@${outro.id}>` },
        { name: "Negociação", value: item },
        { name: "Valor combinado", value: valor }
      )
      .setDescription(
        "A equipe Middleman foi chamada.\n" +
        "Confiram os dados antes de prosseguir. Não enviem senhas ou códigos."
      );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("assumir")
        .setLabel("Assumir atendimento")
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId("confirmar")
        .setLabel("Confirmar recebimento")
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId("finalizar")
        .setLabel("Finalizar ticket")
        .setStyle(ButtonStyle.Danger)
    );

    await canal.send({
      content: `<@${interaction.user.id}> <@${outro.id}> <@&${process.env.MIDDLEMAN_ROLE_ID}>`,
      embeds: [embed],
      components: [row]
    });

    return interaction.editReply(
      `✅ Seu atendimento foi criado: ${canal}`
    );
  }

  if (interaction.isButton()) {
    const canal = interaction.channel;

    if (interaction.customId === "assumir") {
      if (!equipe(interaction))
        return interaction.reply({
          content: "Somente a equipe Middleman pode assumir.",
          ephemeral: true
        });

      return interaction.reply(
        `🛡️ Atendimento assumido por ${interaction.user}.`
      );
    }

    if (interaction.customId === "confirmar") {
      return interaction.reply(
        `✅ ${interaction.user} confirmou a etapa. A equipe deve verificar antes de liberar a negociação.`
      );
    }

    if (interaction.customId === "finalizar") {
      if (!equipe(interaction))
        return interaction.reply({
          content: "Somente a equipe pode finalizar.",
          ephemeral: true
        });

      await interaction.reply("🔒 Atendimento encerrado pela equipe.");
      setTimeout(() => canal.delete().catch(() => {}), 5000);
    }
  }
});

client.login(process.env.TOKEN);
  
