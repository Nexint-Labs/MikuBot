const {Sequelize,DataTypes,Transaction}=require("sequelize");
const {EmbedBuilder}=require("discord.js");
const db=new Sequelize({dialect:"sqlite",storage:"moderation.sqlite",logging:false});
const Cases=db.define("portableCase",{guildId:DataTypes.STRING,caseId:DataTypes.INTEGER,action:DataTypes.STRING,userId:DataTypes.STRING,moderatorId:DataTypes.STRING,reason:DataTypes.TEXT},{indexes:[{unique:true,fields:["guildId","caseId"]}]});
const Config=db.define("portableConfig",{guildId:{type:DataTypes.STRING,primaryKey:true},logChannel:DataTypes.STRING});
let ready;
async function init(){if(!ready)ready=db.sync().catch(error=>{ready=null;throw error;});await ready;}
async function createModerationCase(interaction,action,userId,reason){
    try{await init();return await db.transaction({type:Transaction.TYPES.IMMEDIATE},async transaction=>{
        const guildId=interaction.guildId;
        const last=await Cases.max("caseId",{where:{guildId},transaction});
        const row=await Cases.create({guildId,caseId:(last||0)+1,action,userId,moderatorId:interaction.user.id,reason},{transaction});
        return {error:false,case:row};
    });}catch(error){console.error(error);return {error:true,desc:"Local case storage failed."};}
}
async function containerMaker(interaction,reason,action){return new EmbedBuilder().setTitle("Moderation: "+action).setDescription(("Server: "+interaction.guild.name+"\nReason: "+reason).slice(0,4096));}
async function moderateContainer(client,guildId,type,description){
    try{await init();const config=await Config.findByPk(guildId);if(!config?.logChannel)return;const channel=await client.channels.fetch(config.logChannel);if(channel?.guildId===guildId&&channel.isTextBased())await channel.send({content:(type+": "+description).slice(0,1900),allowedMentions:{parse:[]}});}catch(error){console.error("Moderation log failed",error);}
}
module.exports={createModerationCase,containerMaker,moderateContainer,Config,Cases,init};
