import React,{useState} from 'react'
import {useApp} from './ui'
export const passId=t=>'#'+String(t.number??t.id).padStart(5,'0')
async function downloadPdf(event,records,homes,t){
 const [{PDFDocument,PageSizes},{default:QRCode}]=await Promise.all([import('pdf-lib'),import('qrcode')])
 await document.fonts.ready
 const pdf=await PDFDocument.create()
 pdf.setTitle('PARAL JUMA MASJID · '+event.title)
 const [width,height]=PageSizes.A4,margin=18,cellW=(width-margin*2)/2,cellH=(height-margin*2)/5
 const sorted=[...records].sort((a,b)=>a.number-b.number)
 let page
 for(const [index,token] of sorted.entries()){
   if(index%10===0)page=pdf.addPage(PageSizes.A4)
   const home=homes.get(token.homeId)
   const canvas=document.createElement('canvas');canvas.width=900;canvas.height=Math.round(900*cellH/cellW)
   const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
   ctx.strokeStyle='#b7c9c1';ctx.lineWidth=2;ctx.setLineDash([8,7]);ctx.strokeRect(2,2,canvas.width-4,canvas.height-4)
   const qr=await QRCode.toCanvas(token.qrCode,{width:330,margin:4,errorCorrectionLevel:'M'})
   ctx.drawImage(qr,10,(canvas.height-330)/2)
   ctx.fillStyle='#14573e';ctx.font='bold 30px Manjari';ctx.fillText('PARAL JUMA MASJID',352,70)
   ctx.font='bold 43px Manjari';ctx.fillText(event.title,352,139,520)
   ctx.fillText(passId(token)+'   ·   × '+token.count,352,212,520)
   ctx.font='36px Manjari';ctx.fillText(home.number,352,276,520);ctx.fillText(home.name||'',352,333,520)
   ctx.font='27px Manjari';ctx.fillText(event.date+'   '+event.time+' IST',352,394,520)
   ctx.fillText(t('Members aged 5+','അഞ്ച് വയസ്സും അതിൽ കൂടുതലുമുള്ള അംഗങ്ങൾ')+' · '+(token.eligibleMembers??'—'),352,448,520)
   const image=await pdf.embedJpg(await (await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.97))).arrayBuffer())
   page.drawImage(image,{x:margin+index%2*cellW,y:height-margin-(Math.floor(index%10/2)+1)*cellH,width:cellW,height:cellH})
 }
 const url=URL.createObjectURL(new Blob([await pdf.save()],{type:'application/pdf'}))
 const link=document.createElement('a');link.href=url;link.download='programme-'+event.id+'-household-passes-A4.pdf';link.click()
 setTimeout(()=>URL.revokeObjectURL(url),10000)
}
export function BulkDownload({event,records,homes}){
 const {admin,t,toast}=useApp(),[busy,setBusy]=useState(false)
 if(!admin)return null
 return <button className="btn sm" disabled={busy||!records.length} onClick={async()=>{setBusy(true);try{await downloadPdf(event,records,homes,t)}catch{toast(t('PDF export failed. Try again.','PDF തയ്യാറാക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക.'),'error')}finally{setBusy(false)}}}>{busy?t('Preparing PDF…','PDF തയ്യാറാക്കുന്നു…'):t('Download all passes · A4 PDF','എല്ലാ പാസുകളും · A4 PDF')}</button>
}
