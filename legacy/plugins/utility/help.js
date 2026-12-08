const {SlashCommandBuilder,MessageFlags,EmbedBuilder,PermissionsBitField}=require("discord.js");
module.exports={cooldown:3,data:new SlashCommandBuilder().setName("help").setDescription("List available commands.").addIntegerOption(o=>o.setName("page").setDescription("Page number.").setMinValue(1)),async execute(i){
    const commands=[];
    for(const command of i.client.commands.values()){
        const data=command.data.toJSON();
        if(data.type && data.type!==1)continue;
        if(data.default_member_permissions!=null&&(!i.memberPermissions||!i.memberPermissions.has(BigInt(data.default_member_permissions))))continue;
        if(!i.guildId&&data.contexts&&!data.contexts.includes(1)&&!data.contexts.includes(2))continue;
        commands.push("/"+data.name+": "+data.description);
    }
    commands.sort();
    const page=i.options.getInteger("page")??1;
    const pages=Math.max(1,Math.ceil(commands.length/15));
    const description=page>pages?"Choose a page from 1 to "+pages+".":commands.slice((page-1)*15,page*15).join("\n")||"No commands available.";
    await i.reply({embeds:[new EmbedBuilder().setTitle("Help").setDescription(description).setFooter({text:"Page "+page+"/"+pages}).setColor(0x00cccc)],flags:MessageFlags.Ephemeral});
}};
