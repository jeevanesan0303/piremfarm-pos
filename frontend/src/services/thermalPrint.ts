import css from '../components/farm/ThermalReceipt.css?inline';

export type ReceiptPaper = '80mm' | '58mm';

/**
 * Print only the rendered thermal ticket. The browser's printer dialog still
 * controls the actual paper, driver margins and scaling.
 */
export async function printThermalReceipt(ticket: HTMLElement, paper: ReceiptPaper): Promise<void> {
  // Build from React-rendered DOM (all text values are escaped).
  const clone = ticket.cloneNode(true) as HTMLElement;
  clone.dataset.paper = paper;
  const originalImages=Array.from(ticket.querySelectorAll('img'));
  clone.querySelectorAll('img').forEach((img,i)=>{
    const source=originalImages[i];
    if(source) img.src=source.currentSrc||source.src;
  });

  const frame=document.createElement('iframe');
  frame.title='Pirem Farm thermal receipt';
  frame.name='prem-farm-thermal-print';
  frame.setAttribute('aria-hidden','true');
  frame.tabIndex=-1;
  Object.assign(frame.style,{
    position:'fixed',left:'-10000px',top:'0',width:paper,height:'300mm',
    border:'0',pointerEvents:'none'
  });

  let fallback:number|undefined;
  const cleanup=()=>{
    if(fallback!==undefined)window.clearTimeout(fallback);
    frame.remove();
  };

  try {
    await new Promise<void>((resolve,reject)=>{
      const timer=window.setTimeout(()=>reject(new Error('The print document could not be prepared. Try again.')),6000);
      frame.addEventListener('load',()=>{
        window.clearTimeout(timer);
        resolve();
      },{once:true});
      frame.addEventListener('error',()=>{
        window.clearTimeout(timer);
        reject(new Error('Unable to load the receipt for printing.'));
      },{once:true});
      frame.srcdoc='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Pirem Farm Receipt</title><style>'+css+'</style></head><body>'+clone.outerHTML+'</body></html>';
      document.body.appendChild(frame);
    });
    const win=frame.contentWindow;
    const doc=frame.contentDocument;
    if(!win||!doc)throw new Error('No printer document is available.');
    // Ensure the logo is loaded (or gracefully omitted if its file is missing).
    await Promise.race([
      Promise.all(Array.from(doc.images).map(async image=>{
        try{await image.decode()}catch{if(!image.naturalWidth)image.style.display='none'}
      })),
      new Promise(resolve=>window.setTimeout(resolve,2000))
    ]);
    // Keep the isolated frame alive until the user exits the native print UI.
    win.addEventListener('afterprint',()=>window.setTimeout(cleanup,1200),{once:true});
    fallback=window.setTimeout(cleanup,10*60*1000);
    win.focus();
    win.print();
  } catch(error){
    cleanup();
    throw error;
  }
}
