async function searchGif(query,key=process.env.KLIPY_API_KEY){
    if(!key)return null;
    try{
        const url=new URL("https://api.klipy.com/v2/search");
        url.search=new URLSearchParams({q:query,key,limit:"20",contentfilter:"high",random:"1"});
        const response=await fetch(url,{signal:AbortSignal.timeout(8000)});
        if(!response.ok)return null;
        const json=await response.json();
        const candidates=[];
        for(const result of json.results??[]){if(result.itemurl!=="https://klipy.com/gifs/hatsune-miku-diddy"&&result.media_formats?.gif?.url)candidates.push(result);}
        if(!candidates.length)return null;
        const result=candidates[Math.floor(Math.random()*candidates.length)];
        return {url:result.itemurl,shortURL:result.media_formats.gif.url};
    }catch{return null;}
}
module.exports={searchGif};
