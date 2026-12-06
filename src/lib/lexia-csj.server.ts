import { load } from "cheerio";
import { z } from "zod";
import { referenceUrl,documentUrl,type CsjSearch } from "./lexia-legal";
const base="https://www.csj.gov.py/jurisprudencia";
const rowSchema=z.object({CodigoJurisprudencia:z.number(),NoResolucionJudicial:z.number(),CaratulaPublicacion:z.string().nullable(),FechaResolucionJudicial:z.string(),NormasReferencia:z.string().nullable(),TipoResolucionJudicial:z.object({DescripcionTipoResolucionJudicial:z.string()}),Sala:z.object({DescripcionSala:z.string()}),Materia:z.object({DescripMateria:z.string().nullable()}),TieneDocumento:z.boolean().optional()});
async function csjSigningKey(){
 const secret=process.env["SUPABASE_SERVICE_ROLE_KEY"]||process.env["LOVABLE_API_KEY"];
 if(!secret)throw new Error("Configuración del servidor incompleta para validar consultas CSJ.");
 return crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
}
async function hmacHex(payload:string){
 const key=await csjSigningKey();
 const sig=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(payload));
 return Array.from(new Uint8Array(sig),b=>b.toString(16).padStart(2,"0")).join("");
}
export async function signCsjDetailCode(code:number){
 const exp=Math.floor(Date.now()/1000)+3600;
 const sig=await hmacHex(`csj-detail:${code}:${exp}`);
 return `${exp}.${sig}`;
}
export async function verifyCsjDetailToken(code:number,token:string){
 const parts=token.split(".");
 if(parts.length!==2)return false;
 const exp=Number(parts[0]);
 const sig=parts[1]??"";
 if(!Number.isInteger(exp)||exp<Math.floor(Date.now()/1000)||!/^[0-9a-f]{64}$/.test(sig))return false;
 const expected=await hmacHex(`csj-detail:${code}:${exp}`);
 if(expected.length!==sig.length)return false;
 let diff=0;
 for(let i=0;i<expected.length;i++)diff|=expected.charCodeAt(i)^sig.charCodeAt(i);
 return diff===0;
}
export async function searchOfficialCases(params:CsjSearch) {
 let cookie="";
 const call=async(path:string,body?:URLSearchParams)=>{
  const response=await fetch(`${base}${path}`,{method:body?'POST':'GET',headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/x-www-form-urlencoded','X-Requested-With':'XMLHttpRequest'}:{})},...(body?{body:body.toString()}:{}),signal:AbortSignal.timeout(25000),redirect:'error'});
  const setCookies=response.headers.getSetCookie?.()??[];
  if(setCookies.length)cookie=[cookie,...setCookies.map(c=>c.split(';')[0])].filter(Boolean).join('; ');
  if(!response.ok)throw new Error(`CSJ no disponible (${response.status}).`);
  return response;
 };
 const criteria=load(await (await call('/Home/Criterios')).text());
 const form=new URLSearchParams();
 const token=criteria('input[name="__RequestVerificationToken"]').val();if(typeof token==='string')form.set('__RequestVerificationToken',token);
 const option=(name:string,text:string)=>criteria(`select[name="${name}"] option`).toArray().find(el=>criteria(el).text().trim().toLowerCase()===text.toLowerCase());
 form.set('PalabrasTexto',params.q);form.set('Anno',params.year||(!params.q&&!params.number?String(new Date().getUTCFullYear()):''));form.set('Numero',params.number);form.set('TipoResolucion','');form.set('RangoFecha','');form.set('NormasReferencia','');
 for(const [name,text] of [['Salas',params.sala],['Materias',params.materia]]){if(!name||!text)continue;const el=option(name,text);if(el)form.set(name,criteria(el).attr('value')??'');}
 await call('/Home/Busqueda',form);
 const data=new URLSearchParams({draw:'1',start:String(params.page*10),length:'10','search[value]':'','search[regex]':'false','order[0][column]':'3','order[0][dir]':'desc'});
 ['CodigoJurisprudencia','TipoResolucionJudicial.DescripcionTipoResolucionJudicial','NoResolucionJudicial','FechaResolucionJudicial','CaratulaPublicacion','Sala.DescripcionSala'].forEach((n,i)=>{data.set(`columns[${i}][data]`,n);data.set(`columns[${i}][name]`,'');data.set(`columns[${i}][searchable]`,'true');data.set(`columns[${i}][orderable]`,'true');data.set(`columns[${i}][search][value]`,'');data.set(`columns[${i}][search][regex]`,'false');});
 const parsed=z.object({recordsFiltered:z.number(),data:z.array(rowSchema)}).parse(await (await call('/Jurisprudencias/GetData',data)).json());
 const rows=await Promise.all(parsed.data.map(async r=>({id:r.CodigoJurisprudencia,detailToken:await signCsjDetailCode(r.CodigoJurisprudencia),title:r.CaratulaPublicacion??'Sin carátula publicada',reference:`${r.TipoResolucionJudicial.DescripcionTipoResolucionJudicial} N° ${r.NoResolucionJudicial}`,date:new Date(Number(r.FechaResolucionJudicial.match(/-?\d+/)?.[0])).toISOString().slice(0,10),chamber:r.Sala.DescripcionSala,subject:r.Materia.DescripMateria??'',legal:r.NormasReferencia??'',url:referenceUrl(r.CodigoJurisprudencia),pdf:r.TieneDocumento?documentUrl(r.CodigoJurisprudencia):null})));
 return {total:parsed.recordsFiltered,checkedAt:new Date().toISOString(),rows};
}
export async function officialCaseDetail(code:number,token:string) {
 if(!(await verifyCsjDetailToken(code,token)))throw new Error('La ficha solicitada no proviene de una búsqueda válida o expiró.');
 const r=await fetch(`${base}/Home/Detalle?codigo=${code}`,{signal:AbortSignal.timeout(25000),redirect:'error'});if(!r.ok)throw new Error('No se pudo leer el fallo oficial.');const $=load(await r.text());$('script,style,nav,footer').remove();return {text:$('body').text().replace(/\s+/g,' ').trim().slice(0,45000),url:referenceUrl(code)};
}
