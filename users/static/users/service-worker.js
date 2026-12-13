const CACHE="educore-public-v1", offline="/static/users/offline.html"
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll([offline,"/static/users/favicon.svg"]))))
self.addEventListener("activate",event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith("educore-public-")&&key!==CACHE)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener("message",e=>{if(e.data==="activate")self.skipWaiting()})
self.addEventListener("fetch",event=>{
 const url=new URL(event.request.url)
 if(event.request.method!=="GET"||url.origin!==self.location.origin||url.pathname.startsWith("/api/"))return
 if(event.request.mode==="navigate")event.respondWith(fetch(event.request).catch(()=>caches.match(offline)))
 else if(url.pathname==="/static/users/favicon.svg")event.respondWith(caches.match(url.pathname).then(hit=>hit||fetch(event.request)))
})

async function stream(event,path,retry=false){
 const client=await self.clients.get(event.clientId)
 if(!client)return new Response(null,{status:401})
 const channel=new MessageChannel()
 const token=await new Promise(resolve=>{
   const timer=setTimeout(()=>resolve(""),10000)
   channel.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data)}
   client.postMessage({type:"videoAuth",retry},[channel.port2])
 })
 channel.port1.close()
 if(!token)return new Response(null,{status:401})
 const headers=new Headers({Authorization:"Bearer "+token})
 const range=event.request.headers.get("Range")
 if(range)headers.set("Range",range)
 const response=await fetch(path,{headers,redirect:"error",cache:"no-store"})
 return response.status===401&&!retry?stream(event,path,true):response
}
self.addEventListener("fetch",event=>{
 const url=new URL(event.request.url)
 if(event.request.method==="GET"&&url.origin===self.location.origin&&/^[/]api[/]files[/][0-9]+[/]stream[/]$/.test(url.pathname))
   event.respondWith(stream(event,url.pathname.slice(0,-7)))
})
