import React,{useState,useEffect} from "react"
import {useLocation,useNavigate} from "react-router-dom"
import {QueryClient} from "@tanstack/react-query"
import {motion} from "framer-motion"
import {Download} from "lucide-react"
export const client=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0,refetchOnWindowFocus:false}}})
type User={role:string;temporary:boolean}
const aliases:Record<string,string>={home:'dashboard',journal:'gradebook'}
export function usePages(me:User|null,loading:boolean,allowed:string[],onRoute:(name:string,id?:number)=>void){
 const {pathname}=useLocation()
 const navigate=useNavigate()
 const target=(page:string)=>'/'+me?.role+'/'+(aliases[page]||page)
 useEffect(()=>{
 if(loading)return
 if(!me||me.temporary){
 const path=me?'/change-password':'/login'
 if(pathname!==path)navigate(path,{replace:true})
 return
 }
 if(['/','/login','/change-password'].includes(pathname)){navigate(target("home"),{replace:true});return}
 const [,role,slug,id,...rest]=pathname.split('/')
 const key=({dashboard:'home',gradebook:'journal',users:'students',review:'submissions'} as Record<string,string>)[slug]||slug
 if(!['student','teacher','admin'].includes(role)||rest.length||id&&!/^\d+$/.test(id)){onRoute('404');return}
 if(role!==me.role){onRoute('403');return}
 onRoute(allowed.includes(key)?key:'404',id?Number(id):undefined)
 },[pathname,me?.role,me?.temporary,loading])
 return (key:string)=>navigate(target(key))
}
type InstallPrompt=Event&{prompt:()=>Promise<void>}
let deferred:InstallPrompt|null=null
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferred=e as InstallPrompt;window.dispatchEvent(new Event('installReady'))})
export function Installer(){
 const [ready,set]=useState(!!deferred)
 useEffect(()=>{const ready=()=>set(true);window.addEventListener("installReady",ready);return()=>window.removeEventListener("installReady",ready)},[])
 return <div className="panel"><h2>EduCore ilovasi</h2>{ready?<button className="primary mt-4" onClick={async()=>{await deferred?.prompt();deferred=null;set(false)}}><Download/>Ilovani o‘rnatish</button>:<p>iPhone yoki iPad’da Safari orqali Ulashish → Bosh ekranga qo‘shish. Android’da Chrome menyusidan “Ilovani o‘rnatish” yoki “Bosh ekranga qo‘shish”ni tanlang.</p>}<small>Jadval va shaxsiy ma’lumotlarni ko‘rish uchun internet kerak.</small></div>
}
export function Updates(){
 const [worker,set]=useState<ServiceWorker|null>(null)
 useEffect(()=>{
 if(!('serviceWorker' in navigator))return
 navigator.serviceWorker.register('/sw.js').then(reg=>{
 if(reg.waiting)set(reg.waiting)
 reg.onupdatefound=()=>{const next=reg.installing;if(next)next.onstatechange=()=>{if(next.state==='installed'&&navigator.serviceWorker.controller)set(next)}}
 }).catch(()=>console.warn('Oflayn sahifa ishga tushmadi.'))
 },[])
 if(!worker)return null
 return <motion.button initial={{opacity:0}} animate={{opacity:1}} className="toast" onClick={()=>{navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});worker.postMessage('activate')}}>Yangi versiya tayyor · Yangilash</motion.button>
}
