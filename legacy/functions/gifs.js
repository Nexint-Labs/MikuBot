const {klipyKey}=require("../config.js");
const {searchGif: search}=require("./portableGifs.js");
async function searchGif(query){const result=await search(query,klipyKey);if(!result)throw new Error("No GIF found or Klipy unavailable.");return result;}
module.exports={searchGif};
