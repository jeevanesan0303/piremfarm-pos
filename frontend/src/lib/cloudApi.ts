export class CloudError extends Error {
  constructor(public status:number,message:string){super(message);this.name='CloudError';}
}
export async function api<T=any>(path:string,method='GET',data?:unknown):Promise<T>{
  const binary=data instanceof Blob;
  let response:Response;
  try { response=await fetch('/api'+path,{method,credentials:'same-origin',headers:data===undefined?{}:{'Content-Type':binary?(data.type||'application/octet-stream'):'application/json'},body:data===undefined?undefined:binary?data:JSON.stringify(data),signal:AbortSignal.timeout(path==='/offline-sales'?8000:path==='/session'?12000:60000)}); }
  catch {throw new CloudError(0,'Unable to reach the POS backend. Check the connection and try again.');}
  let body:any;try{body=await response.json()}catch{throw new CloudError(response.status,'The POS backend returned an invalid response. Check its configuration.');}
  if(!response.ok)throw new CloudError(response.status,body?.message||'The request failed.');
  return body as T;
}
