import React,{useState} from 'react'
import {useForm} from 'react-hook-form'
import {z} from 'zod'
import {Modal} from './forms'
import {fullname,states,kinds} from './config'
import {api} from './api'

export function Batch({db,dialog,close,refresh,notice}:any){
 const grade=dialog.type==="batchGrades"
 const initial=dialog.initial
 const [error,fail]=useState("")
 const {register,watch,handleSubmit,formState:{isSubmitting}}=useForm<any>({shouldUnregister:true,defaultValues:{
 group:initial.group||db.groups[0]?.id,date:initial.date||new Intl.DateTimeFormat('sv-SE',{timeZone:"Asia/Tashkent"}).format(new Date()),period:initial.period||1,
 maximum:100,pass_percent:60,kind:"Nazorat ishi"}})
 const group=+watch("group"),date=watch("date"),period=+watch("period"),name=watch("name")
 const students=db.students.filter((s:any)=>s.groups.includes(group)&&s.is_active!==false)
 async function save(data:any){
  fail("")
  try{
   const rows=students.map((s:any)=>({...data.entries[s.id],student:s.id})).filter((r:any)=>!grade||r.score!=="")
   if(!rows.length)throw Error("Kamida bir o‘quvchi uchun qiymat kiriting.")
   if(grade&&!z.array(z.object({score:z.coerce.number().int().min(0).max(+data.maximum)})).safeParse(rows).success)throw Error("Ball chegaralarini tekshiring.")
   const {entries,...body}=data
   await api((grade?"grades":"attendance")+"/bulk/","POST",{...body,rows,schedule:initial.schedule})
   await refresh();close();notice(rows.length+" ta yozuv saqlandi")
  }catch(e){fail((e as Error).message)}
 }
 return <Modal title={grade?"Sinf ballari":"Sinf davomati"} close={close}><form onSubmit={handleSubmit(save)}>
 <label>Sinf<select {...register("group")} required>{db.groups.filter((g:any)=>!initial.schedule||g.id===group).map((g:any)=><option value={g.id} key={g.id}>{g.name}</option>)}</select></label>
 <label>Sana<input {...register("date")} required type="date" readOnly={!!initial.schedule}/></label>
 {grade?<><label>Ish nomi<input {...register("name")} required/></label>
 <label>Tur<select {...register("kind")}>{kinds.map(k=><option key={k}>{k}</option>)}</select></label>
 <label>Maksimal ball<input {...register("maximum")} required type="number" min={1}/></label>
 <label>O‘tish foizi<input {...register("pass_percent")} required type="number" min={0} max={100}/></label>
 <label>O‘zgartirish sababi<input {...register("reason")}/></label></>:<label>Dars raqami<input type="number" {...register("period")} min={1} required readOnly={!!initial.schedule}/></label>}
 {!students.length&&<p>Faol o‘quvchilar topilmadi.</p>}
 {students.map((s:any)=>{
 const old=(grade?db.grades:db.attendance).find((x:any)=>x.student===s.id&&x.group===group&&x.date===date&&(grade?x.assessment&&x.name===name:x.period===period))
 const prefix="entries."+s.id+"."
 return <fieldset key={[group,s.id,date,period,old?.id].join("-")}><legend>{fullname(s)}</legend>
 {grade?<input aria-label="Ball" type="number" min={0} max={watch("maximum")} {...register(prefix+"score")} defaultValue={old?.score}/>:<select aria-label="Holat" {...register(prefix+"status")} defaultValue={old?.status||""} required>
 <option value="">Tanlang</option>{(["present","late","absent","excused"] as const).map(k=><option value={k} key={k}>{states[k]}</option>)}</select>}
 <input aria-label="Izoh" placeholder="Izoh" {...register(prefix+(grade?"feedback":"note"))} defaultValue={grade?old?.feedback:old?.note}/></fieldset>})}
 {error&&<p role="alert">{error}</p>}<button className="primary" disabled={!students.length||isSubmitting}>Sinfni saqlash</button>
 </form></Modal>
}
