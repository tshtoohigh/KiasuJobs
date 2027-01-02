// Opt-in public ATS employer boards; no application submissions, resumes,
// private credentials, or arbitrary URL fetches. Employer/provider permission required.
type Obj=Record<string,unknown>;
type Provider="lever"|"greenhouse";
type Workplace="onsite"|"hybrid"|"remote";
type Board={id:string; company:string; defaultWorkplace?:Workplace};
const obj=(v:unknown):Obj=>v&&typeof v==="object"&&!Array.isArray(v)?v as Obj:{};
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
const safeText=(v:unknown,n:number)=>str(v).replace(/[<>]/g,"").slice(0,n);
const restricted=/\b(?:casino|gambling|betting|bookmaker|bartender|alcohol|liquor|brewery|distillery|nightclub|tobacco|vaping|adult entertainment|firearms|armed|security officer|senior|principal|director|head of)\b/i;
const role=(title:string,commitment="")=>/\bintern(?:ship)?\b/i.test(title+" "+commitment)?"internship" as const:/\bpart[ -]?time\b/i.test(title+" "+commitment)?"part_time" as const:null;
const singapore=(location:unknown)=>/^singapore(?:,\s*(?:singapore|sg))?$/i.test(str(location));
function workplace(value:unknown,fallback?:Workplace):Workplace|null {
  const v=str(value).toLowerCase();
  return v==="on-site"||v==="onsite"?"onsite":v==="hybrid"||v==="remote"?v:(!v||v==="unspecified")?fallback??null:null;
}
export function parseBoards(value:string):Board[]{
  const raw=JSON.parse(value||"[]");
  if(!Array.isArray(raw)||raw.length<1||raw.length>4)throw Error("Configure 1–4 authorised employer boards");
  const boards=raw.map((x:unknown)=>{
    const a=obj(x),id=str(a.id),company=safeText(a.company,120),mode=a.defaultWorkplace;
    if(!/^[a-zA-Z0-9_-]{1,80}$/.test(id)||company.length<2||
       restricted.test(company)||(mode!==undefined&&mode!=="onsite"&&mode!=="hybrid"&&mode!=="remote"))throw Error("Invalid authorised employer board");
    return {id,company,defaultWorkplace:mode} as Board;
  });
  if(new Set(boards.map(b=>b.id.toLowerCase())).size!==boards.length)throw Error("Duplicate employer board");
  return boards;
}
function verifiedUrl(provider:Provider,raw:unknown,board:string,id:string):string|null{
  try{
    const u=new URL(str(raw)),p=u.pathname.split("/").filter(Boolean);
    if(u.protocol!=="https:"||u.username||u.password||u.port||p[0]?.toLowerCase()!==board.toLowerCase())return null;
    if(provider==="lever"){
      if(u.hostname!=="jobs.lever.co"||p.length!==2||p[1]!==id)return null;
    }else if(!["boards.greenhouse.io","job-boards.greenhouse.io"].includes(u.hostname)||p.length!==3||p[1]!=="jobs"||p[2]!==id)return null;
    u.hash="";return u.toString();
  }catch{return null;}
}
function date(v:unknown):string|null{
  if(typeof v!=="string"&&typeof v!=="number")return null;
  const d=new Date(v);return Number.isFinite(d.getTime())&&d.getTime()<=Date.now()?d.toISOString():null;
}
function base(provider:Provider,b:Board,id:string,url:string,title:string,employment_type:"internship"|"part_time",job_type:Workplace,published_at:string|null){
  return {source:provider,external_id:b.id.toLowerCase()+":"+id,external_url:url,title,
    description:"Singapore employer vacancy. Visit the original posting to check the duties, eligibility, schedule, salary and application requirements.",
    requirements:[],salary_min:null,salary_max:null,salary_currency:"SGD",location:"Singapore",job_type,employment_type,
    industry:null,company_name:b.company,company_logo_url:null,status:"draft" as const,published_at};
}
export function mapLever(raw:unknown,b:Board){
  const r=obj(raw),c=obj(r.categories),id=str(r.id),title=safeText(r.text,200);
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)||str(r.country).toUpperCase()!=="SG"||
    !singapore(c.location)||title.length<2||restricted.test(title+" "+b.company))return null;
  const url=verifiedUrl("lever",r.hostedUrl,b.id,id),employment=role(title,str(c.commitment)),mode=workplace(r.workplaceType,b.defaultWorkplace);
  return url&&employment&&mode?base("lever",b,id,url,title,employment,mode,date(r.createdAt)):null;
}
export function greenhouseCandidate(raw:unknown){
  const r=obj(raw),id=typeof r.id==="number"&&Number.isSafeInteger(r.id)?String(r.id):str(r.id);
  const title=safeText(r.title,200);
  return /^[1-9]\d{0,19}$/.test(id)&&r.internal_job_id!=null&&singapore(obj(r.location).name)&&title.length>=2&&!restricted.test(title)&&role(title)?id:null;
}
export function mapGreenhouse(raw:unknown,b:Board,expectedId:string){
  const r=obj(raw),id=greenhouseCandidate(r),title=safeText(r.title,200);
  if(id!==expectedId||!id)return null;
  if(r.application_deadline!=null){
    const deadline=Date.parse(str(r.application_deadline));
    if(!Number.isFinite(deadline)||deadline<=Date.now())return null;
  }
  const url=verifiedUrl("greenhouse",r.absolute_url,b.id,id),employment=role(title);
  // Greenhouse's standard job board does not provide a workplace type.
  // An explicit employer-confirmed default is required rather than inventing one.
  const mode=b.defaultWorkplace;
  return url&&employment&&mode?base("greenhouse",b,id,url,title,employment,mode,date(r.first_published)):null;
}
type Job=NonNullable<ReturnType<typeof mapLever>>;
export async function fetchEmployerBoards(provider:Provider,boards:Board[],get:(url:string,timeout?:number)=>Promise<unknown>){
  const jobs:Job[]=[];let received=0,rejected_location=0,rejected_other=0;
  await Promise.all(boards.map(async b=>{
    if(provider==="lever"){
      const payload=await get("https://api.lever.co/v0/postings/"+encodeURIComponent(b.id)+"?mode=json&limit=100&skip=0",8000);
      if(!Array.isArray(payload))throw Error("Unexpected employer feed");
      for(const raw of payload.slice(0,100)){
        received++;const job=mapLever(raw,b);
        if(job)jobs.push(job);
        else if(str(obj(raw).country).toUpperCase()!=="SG"||!singapore(obj(obj(raw).categories).location))rejected_location++;
        else rejected_other++;
      }
    }else{
      const root="https://boards-api.greenhouse.io/v1/boards/"+encodeURIComponent(b.id)+"/jobs";
      const payload=obj(await get(root,8000));
      if(!Array.isArray(payload.jobs))throw Error("Unexpected employer feed");
      const ids=new Set<string>();
      for(const raw of payload.jobs){
        received++;const id=greenhouseCandidate(raw);
        if(id)ids.add(id);
        else if(!singapore(obj(obj(raw).location).name))rejected_location++;
        else rejected_other++;
      }
      await Promise.all([...ids].slice(0,5).map(async id=>{
        const detail=await get(root+"/"+encodeURIComponent(id),8000);
        const job=mapGreenhouse(detail,b,id);
        if(job)jobs.push(job);else rejected_other++;
      }));
    }
  }));
  const unique=[...new Map(jobs.map(j=>[j.external_id,j])).values()];
  unique.sort((a,b)=>(b.published_at??"").localeCompare(a.published_at??"")||a.external_id.localeCompare(b.external_id));
  return {jobs:unique.slice(0,40),received,rejected_location,rejected_other};
}
